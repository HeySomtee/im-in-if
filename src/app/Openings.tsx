import type { AiRun } from '../ai/service';
import { useEffect, useRef, useState } from "react";
import type { OpeningList, OpeningPage } from "../server/negotiation";
import type { Board } from "../server/store";
import type { Order, Terms } from "../matching/model";
import { Action, GlassPanel, Lots } from "../design/system";
import { inspectProposal } from "../matching/proposal";
import { Composer } from "./Composer";
import { ExchangeCanvas } from "./ExchangeCanvas";
import {
  AppShell,
  ErrorNotice,
  PageFooter,
  Pagination,
  SearchBox,
  api,
  fitUrl,
  readDraft,
  removeDraft,
  roomUrl,
  updateQuery,
  useRemote,
  writeDraft,
} from "./navigation";
import "./openings.css";
export const openingUrl = (id: string) => `#openings/${encodeURIComponent(id)}`;
function Availability({ terms }: { terms: Pick<Terms, "from" | "until"> }) {
  return (
    <dl className="opening-availability">
      <div>
        <dt>Available from</dt>
        <dd>
          {terms.from ? (
            <time dateTime={terms.from}>
              {new Date(terms.from).toLocaleString()}
            </time>
          ) : (
            "Now"
          )}
        </dd>
      </div>
      <div>
        <dt>Expires</dt>
        <dd>
          {terms.until ? (
            <time dateTime={terms.until}>
              {new Date(terms.until).toLocaleString()}
            </time>
          ) : (
            "No expiry"
          )}
        </dd>
      </div>
    </dl>
  );
}
function Status({ opening }: { opening: OpeningPage["opening"] }) {
  return (
    <span className={`opening-state${opening.fit ? " is-ready" : ""}`}>
      {opening.agreementId ? "Agreement recorded" : opening.state === "closed"
        ? "Closed"
        : opening.stale
          ? "An IF is unavailable"
          : opening.fit
            ? "Ready to review"
            : "Looking for a connection"}
    </span>
  );
}
export function Openings({ params }: { params: URLSearchParams }) {
  const q = params.get("q") ?? "",
    mine = params.get("mine") === "1";
  const remote = useRemote<OpeningList>(
    `openings?${new URLSearchParams({ q, mine: mine ? "1" : "0", offset: params.get("offset") ?? "0" })}`,
  );
  return (
    <AppShell openings>
      <main className="app-page">
        <div className="app-heading">
          <div>
            <h1>Shared trade proposals</h1>
            <p>See what a trade still needs, offer your part or open an agreement.</p>
          </div>
          <a className="ui-action" href="#rooms">
            Browse rooms
          </a>
        </div>
        <div className="app-offer-search opening-search">
          <SearchBox
            value={q}
            onSearch={(q) => updateQuery({ q, offset: 0 })}
            label="Search Openings"
            placeholder="Search Openings…"
          />
          <label className="app-mine">
            <input
              type="checkbox"
              checked={mine}
              onChange={(e) =>
                updateQuery({ mine: e.target.checked ? "1" : "", offset: 0 })
              }
            />{" "}
            My Openings
          </label>
        </div>
        {remote.error && (
          <ErrorNotice message={remote.error} retry={remote.refresh} />
        )}{" "}
        {!remote.data && !remote.error && (
          <p role="status">Finding Openings…</p>
        )}
        {remote.data && (
          <>
            {remote.data.items.length ? (
              <ul className="opening-results">
                {remote.data.items.map((opening) => (
                  <li key={opening.id}>
                    <a href={openingUrl(opening.id)}>
                      <div className="opening-result-title">
                        <h2>{opening.title}</h2>
                        <Status opening={opening} />
                      </div>
                      {!opening.agreementId && <div className="opening-result-terms">
                        <div>
                          <span>Still needed</span>
                          {opening.gaps.length ? (
                            <Lots items={opening.gaps} />
                          ) : (
                            <strong>
                              {opening.fit
                                ? "All conditions fit"
                                : "Compatible participants"}
                            </strong>
                          )}
                        </div>
                        <div>
                          <span>Available to connect</span>
                          {opening.available.length ? (
                            <Lots items={opening.available} />
                          ) : (
                            <strong>Review participant terms</strong>
                          )}
                        </div>
                      </div>}
                      <div className="opening-result-footer">
                        <span>
                          {opening.members.length}{" "}
                          {opening.members.length === 1
                            ? "participant"
                            : "participants"}{" "}
                          · Revision {opening.version}
                        </span>
                        <span>{opening.agreementId ? "See agreed trade" : "Open proposal"} →</span>
                      </div>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="app-empty">
                <h2>
                  {q || mine
                    ? "No Openings match."
                    : "A little closer, together."}
                </h2>
                <p>
                  {q || mine
                    ? "Clear the filters or search for another exchange."
                    : "Connect your IF with others in a room, then share the proposal as an Opening. People can bring the missing piece."}
                </p>
                {q || mine ? (
                  <Action
                    onClick={() => updateQuery({ q: "", mine: "", offset: 0 })}
                  >
                    Clear filters
                  </Action>
                ) : (
                  <a className="ui-action ui-primary" href="#rooms">
                    Find a room
                  </a>
                )}
              </div>
            )}
            <Pagination
              {...remote.data}
              change={(offset) => updateQuery({ offset })}
            />
          </>
        )}
        <PageFooter />
      </main>
    </AppShell>
  );
}
export function ShareOpening({ params }: { params: URLSearchParams }) {
  const room = params.get("room") ?? "",
    memberIds = (params.get("members") ?? "").split("~").filter(Boolean);
  const remote = useRemote<Board>(
    `board?${new URLSearchParams({ room, proposal: memberIds.join("~"), matches: "0" })}`,
  );
  const key = `im-in-if.opening-draft.${room}.${memberIds.join("~")}`;
  const [draft, setDraft] = useState(() =>
    readDraft(key, () => ({
      title: "",
      note: "",
      requestId: crypto.randomUUID(),
    })),
  );
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  useEffect(() => writeDraft(key, draft), [key, draft]);
  const members =
    remote.data?.orders.filter((o) => memberIds.includes(o.id)) ?? [];
  const allowed =
    members.length === memberIds.length &&
    members.some((o) => o.actor === remote.data?.actor) &&
    !members.some((o) => o.actor.startsWith("sample-"));
  const analysis = inspectProposal(members);
  return (
    <AppShell openings>
      <main className="app-page app-create">
        <a className="app-back" href={roomUrl(room)}>
          Back to proposal
        </a>
        <div className="app-heading">
          <div>
            <h1>Share an Opening.</h1>
            <p>
              Everyone whose offer you include will see this proposal in My trades. Their terms stay in their control.
            </p>
          </div>
        </div>
        {remote.error && (
          <ErrorNotice message={remote.error} retry={remote.refresh} />
        )}
        <form
          className="app-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (pending || !allowed) return;
            setPending(true);
            setError("");
            try {
              const result = await api<{ id: string }>("openings/share", {
                ...draft,
                room,
                members: memberIds,
              });
              removeDraft(key);
              location.hash = openingUrl(result.id);
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setPending(false);
            }
          }}
        >
          <fieldset disabled={pending || !remote.data}>
            <label>
              Opening title
              <input
                required
                maxLength={80}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="What could someone help complete?"
              />
            </label>
            <label>
              Context{" "}
              <span className="app-optional">
                Optional · visible to everyone
              </span>
              <textarea
                maxLength={500}
                value={draft.note}
                onChange={(e) => setDraft({ ...draft, note: e.target.value })}
                placeholder="Anything a potential participant should know."
              />
            </label>
            <section className="opening-share-review">
              <h2>What you are sharing</h2>
              <ul>
                {members.map((o) => (
                  <li key={o.id}>
                    {o.name}
                    {o.actor === remote.data?.actor ? " · Your IF" : ""}
                  </li>
                ))}
              </ul>
              <dl className="journey-mini-terms">
                <div>
                  <dt>Still needed</dt>
                  <dd>
                    {analysis.gaps.length ? (
                      <Lots items={analysis.gaps} />
                    ) : analysis.fit ? (
                      "Conditions fit"
                    ) : (
                      "Compatible participants"
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Available</dt>
                  <dd>
                    {analysis.available.length ? (
                      <Lots items={analysis.available} />
                    ) : (
                      "See individual conditions"
                    )}
                  </dd>
                </div>
              </dl>
            </section>
            <p className="live-note">
              Publishing makes this proposal visible to everyone. People keep control
              of their own offers and approve the exact trade separately.
            </p>
            {remote.data && !allowed && (
              <ErrorNotice message="Connect your own active IF. Examples and unavailable IFs cannot be shared." />
            )}
            {error && <ErrorNotice message={error} />}
            <div className="app-form-actions">
              <Action primary type="submit" disabled={!allowed}>
                {pending ? "Sharing…" : "Share Opening"}
              </Action>
              <a href={roomUrl(room)}>Cancel</a>
            </div>
          </fieldset>
        </form>
      </main>
    </AppShell>
  );
}
export function OpeningDetail({ id, counterId }: { id: string; counterId: string | null }) {
  const remote = useRemote<OpeningPage>(
      `opening?id=${encodeURIComponent(id)}`,
      5000,
    ),
    data = remote.data;
  const [selected, setSelected] = useState(""),
    [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const retry = useRef<{ payload: string; key: string } | null>(null);
  async function mutate(path: string, payload: Record<string, unknown>) {
    if (pending) return;
    setPending(true);
    setError("");
    const fingerprint = JSON.stringify({ path, payload });
    if (retry.current?.payload !== fingerprint)
      retry.current = { payload: fingerprint, key: crypto.randomUUID() };
    try {
      await api(path, { ...payload, requestId: retry.current.key });
      retry.current = null;
      setNotice(payload.remove === true ? "Your offer was removed from this shared proposal. Other room listings and saved agreements are unaffected." : "Saved. The Opening now shows the current terms.");
      remote.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPending(false);
    }
  }
  const opening = data?.opening,
    locked = pending || !!remote.error || opening?.state === "closed" || !!opening?.agreementId;
  const counterHeading = useRef<HTMLHeadingElement>(null);
  const actionable =
    data?.counters.filter((counter) => counter.canRespond) ?? [];
  const focusedCounter = useRef<string | null>(null);
  useEffect(() => {
    if (!counterId || !data || focusedCounter.current === counterId) return;
    const element = document.getElementById('response-' + counterId);
    if (element) { focusedCounter.current = counterId; element.focus(); }
  }, [counterId, data]);
  function reviewCounters() {
    counterHeading.current?.focus({ preventScroll: true });
    counterHeading.current?.scrollIntoView({
      block: "start",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  const current =
    opening?.members.find((o) => o.id === selected) ?? opening?.members[0];
  return (
    <AppShell
      openings
      fitValid={!!opening?.fit && !opening.agreementId}
      fitKnown={!!opening}
      proposalKey={`opening:${id}`}
    >
      <main className="app-page opening-detail">
        <a className="app-back" href="#openings">
          All Openings
        </a>
        {(remote.error || error) && (
          <ErrorNotice
            message={error || remote.error}
            retry={() => {
              setError("");
              remote.refresh();
            }}
          />
        )}{" "}
        {!data && !remote.error && <p role="status">Opening the proposal…</p>}
        {opening && data && (
          <>
            <div className="app-heading">
              <div>
                <h1>{opening.title}</h1>
                <p>
                  {opening.note ||
                    "See what each person would give and receive."}
                </p>
              </div>
              <Status opening={opening} />
            </div>
            {notice && (
              <p className="live-notice" role="status">
                {notice}
              </p>
            )}
            <div className="opening-layout">
              <section className="opening-main">
                <div className="cp-offer-area">
                  <div className="cp-area-toolbar">
                    <h2>The shared proposal</h2>
                    <span>Revision {opening.version}</span>
                  </div>
                  <ExchangeCanvas
                    orders={opening.members}
                    fit={opening.fit}
                    agreed={!!opening.agreementId}
                    selected={current?.id ?? ""}
                    onSelect={setSelected}
                  />
                  {!opening.agreementId && <div className="opening-balance">
                    <div>
                      <span>Still needed</span>
                      {opening.gaps.length ? (
                        <Lots items={opening.gaps} />
                      ) : (
                        <strong>
                          {opening.fit
                            ? "Every condition fits"
                            : "Compatible participants"}
                        </strong>
                      )}
                    </div>
                    <div>
                      <span>Available to connect</span>
                      {opening.available.length ? (
                        <Lots items={opening.available} />
                      ) : (
                        <strong>Review the conditions below</strong>
                      )}
                    </div>
                  </div>}
                </div>
                <section className="opening-participants">
                  <h2>{opening.agreementId ? "Agreed offers" : "Participant conditions"}</h2>
                  <ul>
                    {opening.members.map((order) => (
                      <li key={order.id}>
                        <div>
                          <h3>{order.name}</h3>
                          <span>
                            {order.actor === data.actor
                              ? "Your IF"
                              : opening.agreementId ? "Agreed offer" : "Proposed offer"}{" "}
                            {opening.agreementId ? "" : "· " + order.state}
                            {order.until &&
                            Date.parse(order.until) <= Date.now()
                              ? " · expired"
                              : ""}
                          </span>
                        </div>
                        <dl>
                          <div>
                            <dt>Gives up to</dt>
                            <dd>
                              <Lots items={order.give} />
                            </dd>
                          </div>
                          <div>
                            <dt>Needs at least</dt>
                            <dd>
                              <Lots items={order.need} />
                            </dd>
                          </div>
                        </dl>
                        <Availability terms={order} />
                        {opening.state === "open" && !opening.agreementId && (
                          <div className="opening-row-actions">
                            {!opening.stale && (
                              <a
                                className="ui-action"
                                href={`${openingUrl(id)}/counter/${encodeURIComponent(order.id)}`}
                              >
                                Counteroffer
                              </a>
                            )}
                            {order.actor === data.actor && (
                                <Action
                                  disabled={locked}
                                  onClick={() =>
                                    void mutate("openings/connect", {
                                      id,
                                      version: opening.version,
                                      order: order.id,
                                      remove: true,
                                    })
                                  }
                                >
                                  {opening.members.length === 1 ? "Remove my offer and close" : "Remove my offer"}
                                </Action>
                              )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              </section>
              <GlassPanel label="Opening next step">
                <section className="live-inspector-content">
                  <div className="live-inspector-heading">
                    <h2>
                      {opening.agreementId ? "Everyone agreed to this trade." : opening.state === "closed" ? "This shared proposal is closed." : actionable.length
                        ? "A counteroffer needs your review."
                        : opening.fit
                          ? "Ready for everyone’s review."
                          : opening.stale
                            ? "This proposal needs an update."
                            : "Your IF could complete it."}
                    </h2>
                    <p>
                      {opening.agreementId ? "Open the agreement to see the transfers everyone approved." : opening.state === "closed" ? "You can still find available offers in the room." : actionable.length
                        ? "Compare the original and proposed conditions before accepting a change to your IF."
                        : opening.fit
                          ? "Every condition fits. Review the transfers and collect individual approvals."
                          : opening.stale
                            ? "An offer expired, was withdrawn or was used in another trade. Each person can remove their own offer. The creator can close this proposal."
                            : "Bring an existing offer, or suggest a change to someone’s conditions."}
                    </p>
                  </div>
                  {actionable.length > 0 && (
                    <Action primary onClick={reviewCounters}>
                      Review {actionable.length}{" "}
                      {actionable.length === 1
                        ? "counteroffer"
                        : "counteroffers"}
                    </Action>
                  )}
                  {opening.agreementId ? <a className="ui-action ui-primary" href={fitUrl(opening.reviewRoom,opening.agreementId)}>View agreement</a> : opening.fit ? (
                    <a
                      className={`ui-action${actionable.length ? "" : " ui-primary"}`}
                      href={fitUrl(opening.reviewRoom, opening.fit.id)}
                    >
                      Review Fit
                    </a>
                  ) : (
                    opening.state === "open" &&
                    !opening.stale && (
                      <a
                        className={`ui-action${actionable.length ? "" : " ui-primary"}`}
                        href={`${openingUrl(id)}/connect`}
                      >
                        Connect your IF
                      </a>
                    )
                  )}
                  {opening.state === 'open' && !opening.stale && <a className="ui-action" href={`${openingUrl(id)}/assistant`}>Find a way · AI</a>}
                  <a
                    className="ui-action"
                    href={`${roomUrl(opening.room)}/new-if`}
                  >
                    Write an IF
                  </a>
                  <a className="app-back" href={roomUrl(opening.room)}>
                    Open room
                  </a>
                  {opening.gaps.length > 0 && (
                    <div className="opening-inspector-gap">
                      <span>Still needed</span>
                      <Lots items={opening.gaps} />
                    </div>
                  )}
                  {opening.state === "open" && !opening.agreementId && <p className="live-note">
                    Changes here are visible to everyone. Removing your offer leaves its room listing and any approval you already gave in place.
                  </p>}
                  {opening.owner === data.actor && opening.state === "open" && !opening.agreementId && (
                    <details className="live-withdraw">
                      <summary>Close this Opening</summary>
                      <p>Your IFs remain available in their rooms.</p>
                      <Action
                        disabled={locked}
                        onClick={() =>
                          void mutate("openings/close", {
                            id,
                            version: opening.version,
                          })
                        }
                      >
                        Confirm close
                      </Action>
                    </details>
                  )}
                </section>
              </GlassPanel>
            </div>
            <section className="opening-counters" aria-label="Counteroffers">
              <div className="opening-section-heading">
                <h2 ref={counterHeading} tabIndex={-1}>
                  Counteroffers
                </h2>
                <span>Latest 50 · originals preserved</span>
              </div>
              {data.counters.length ? (
                data.counters.map((counter) => (
                  <article key={counter.id} id={'response-' + counter.id} tabIndex={-1}>
                    <div className="opening-counter-heading">
                      <h3>{counter.original.name}</h3>
                      <span>
                        {counter.state === "pending" && counter.expired
                          ? "Proposed terms expired"
                          : counter.state === "pending" && counter.stale
                            ? "Outdated revision"
                            : counter.state}
                      </span>
                    </div>
                    <div className="opening-comparison">
                      <div>
                        <h4>Original conditions</h4>
                        <dl>
                          <div>
                            <dt>Gives up to</dt>
                            <dd>
                              <Lots items={counter.original.give} />
                            </dd>
                          </div>
                          <div>
                            <dt>Needs at least</dt>
                            <dd>
                              <Lots items={counter.original.need} />
                            </dd>
                          </div>
                        </dl>
                        <Availability terms={counter.original} />
                      </div>
                      <div>
                        <h4>Proposed conditions</h4>
                        <dl>
                          <div>
                            <dt>Gives up to</dt>
                            <dd>
                              <Lots items={counter.terms.give} />
                            </dd>
                          </div>
                          <div>
                            <dt>Needs at least</dt>
                            <dd>
                              <Lots items={counter.terms.need} />
                            </dd>
                          </div>
                        </dl>
                        <Availability terms={counter.terms} />
                      </div>
                    </div>
                    {counter.note && <p>{counter.note}</p>}
                    {counter.state === "pending" &&
                      !counter.stale &&
                      !counter.expired && (
                        <p className="opening-impact">
                          {counter.preview.fit ? (
                            "These conditions would form a Fit. Fresh approvals will be required."
                          ) : counter.preview.gaps.length ? (
                            <>
                              Still needed after this change:{" "}
                              <Lots items={counter.preview.gaps} />
                            </>
                          ) : (
                            "Resources balance; participant compatibility still needs work."
                          )}
                        </p>
                      )}
                    {(counter.canRespond || counter.canDecline) && (
                      <div className="opening-counter-response">
                        <p>
                          {counter.expired
                            ? "These proposed terms expired. You can decline them and request a fresh counteroffer."
                            : "Accepting publishes these terms as a new IF and withdraws your original. Prior Fit approvals cannot carry over."}
                        </p>
                        <div>
                          {counter.canRespond && (
                            <Action
                              primary
                              disabled={locked}
                              onClick={() =>
                                void mutate("openings/respond", {
                                  counter: counter.id,
                                  version: opening.version,
                                  accept: true,
                                })
                              }
                            >
                              Accept revised conditions
                            </Action>
                          )}
                          <Action
                            disabled={locked}
                            onClick={() =>
                              void mutate("openings/respond", {
                                counter: counter.id,
                                version: opening.version,
                                accept: false,
                              })
                            }
                          >
                            Decline
                          </Action>
                        </div>
                      </div>
                    )}
                  </article>
                ))
              ) : (
                <p className="live-note">
                  No counteroffers yet. Choose a participant’s IF to suggest
                  different terms.
                </p>
              )}
            </section>
          </>
        )}
        <PageFooter />
      </main>
    </AppShell>
  );
}
export function ConnectOpening({
  id,
  params,
}: {
  id: string;
  params: URLSearchParams;
}) {
  const opening = useRemote<OpeningPage>(
      `opening?id=${encodeURIComponent(id)}`,
    ),
    q = params.get("q") ?? "";
  const offers = useRemote<Board>(
    `activity?${new URLSearchParams({ q, offset: params.get("offset") ?? "0", matches: "0" })}`,
  );
  const [selected, setSelected] = useState<Order | null>(null),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const request = useRef(crypto.randomUUID());
  const row = opening.data?.opening;
  const preview =
    row && selected ? inspectProposal([...row.members, selected]) : null;
  return (
    <AppShell openings>
      <main className="app-page">
        <a className="app-back" href={openingUrl(id)}>
          Back to Opening
        </a>
        <div className="app-heading">
          <div>
            <h1>Add your offer to this trade</h1>
            <p>
              Search your open IFs. Review how your conditions change the
              proposal.
            </p>
          </div>
        </div>
        {(opening.error || offers.error || error) && (
          <ErrorNotice
            message={error || opening.error || offers.error}
            retry={() => {
              setError("");
              opening.refresh();
              offers.refresh();
            }}
          />
        )}
        <SearchBox
          value={q}
          onSearch={(q) => updateQuery({ q, offset: 0 })}
          label="Search your IFs"
          placeholder="Search your IF titles or resources…"
        />
        <div className="opening-join-layout">
          <section>
            {offers.data && (
              <>
                <ul className="opening-choice-list">
                  {offers.data.orders
                    .filter((o) => offers.data!.page.ids.includes(o.id))
                    .map((order) => (
                      <li key={order.id}>
                        <button
                          disabled={
                            pending ||
                            row?.members.some((o) => o.id === order.id)
                          }
                          aria-pressed={selected?.id === order.id}
                          onClick={() => {
                            setSelected(order);
                            request.current = crypto.randomUUID();
                          }}
                        >
                          <strong>{order.name}</strong>
                          <span>
                            Gives <Lots items={order.give} /> · Needs{" "}
                            <Lots items={order.need} />
                          </span>
                        </button>
                      </li>
                    ))}
                </ul>
                {!offers.data.orders.length && (
                  <div className="app-empty">
                    <h2>
                      {q
                        ? "No matching IFs."
                        : "Start with your own conditions."}
                    </h2>
                    <p>
                      {q
                        ? "Try another resource or clear the search."
                        : "Post an IF, then return here to connect it."}
                    </p>
                    {row && (
                      <a
                        className="ui-action ui-primary"
                        href={`${roomUrl(row.room)}/new-if`}
                      >
                        Write an IF
                      </a>
                    )}
                  </div>
                )}
                <Pagination
                  {...offers.data.page}
                  change={(offset) => updateQuery({ offset })}
                />
              </>
            )}
          </section>
          <GlassPanel label="Connection review">
            <section className="live-inspector-content">
              <div className="live-inspector-heading">
                <h2>{selected?.name ?? "Select your IF."}</h2>
                <p>
                  {preview?.fit
                    ? "Your IF completes a valid Fit."
                    : selected
                      ? "See what is still needed after connecting."
                      : "Only your own open IFs appear here."}
                </p>
              </div>
              {preview && (
                <>
                  <dl className="live-terms">
                    <div>
                      <dt>Still needed</dt>
                      <dd>
                        {preview.gaps.length ? (
                          <Lots items={preview.gaps} />
                        ) : preview.fit ? (
                          "All conditions fit"
                        ) : (
                          "Compatible participants"
                        )}
                      </dd>
                    </div>
                  </dl>
                  <Action
                    primary
                    disabled={
                      pending ||
                      !row ||
                      row.stale ||
                      row.state !== "open" ||
                      !!opening.error
                    }
                    onClick={async () => {
                      if (!row || !selected) return;
                      setPending(true);
                      setError("");
                      try {
                        await api("openings/connect", {
                          id,
                          version: row.version,
                          order: selected.id,
                          requestId: request.current,
                        });
                        location.hash = openingUrl(id);
                      } catch (err) {
                        setError((err as Error).message);
                      } finally {
                        setPending(false);
                      }
                    }}
                  >
                    {pending ? "Connecting…" : "Connect this IF"}
                  </Action>
                </>
              )}
              <p className="live-note">
                This adds your offer to the shared proposal for everyone to see.
                You can remove your own offer until everyone agrees.
              </p>
            </section>
          </GlassPanel>
        </div>
      </main>
    </AppShell>
  );
}
export function CounterOpening({ id, target, params }: { id: string; target: string; params: URLSearchParams }) {
  const suggestionId = params.get('suggestion');
  const suggestion = useRemote<AiRun>(suggestionId ? `ai/run?id=${encodeURIComponent(suggestionId)}` : null);
  const suggestionIndex = Number(params.get('index'));
  const result = suggestion.data?.result?.kind === 'research' ? suggestion.data.result : null;
  const candidate = Number.isInteger(suggestionIndex) && suggestionIndex >= 0 ? result?.counteroffers[suggestionIndex] : undefined;
  const remote = useRemote<OpeningPage>(`opening?id=${encodeURIComponent(id)}`),
    row = remote.data?.opening;
  const original = row?.members.find((o) => o.id === target);
  const validSuggestion = !suggestionId || (candidate?.target === target && result?.opening === id && result.version === row?.version && !suggestion.data?.stale && suggestion.data?.state === 'complete');
  return (
    <AppShell openings>
      <main className="app-page app-create">
        <a className="app-back" href={openingUrl(id)}>
          Back to Opening
        </a>
        <div className="app-heading">
          <div>
            <h1>Propose a counteroffer.</h1>
            <p>
              The original stays intact until its owner accepts new conditions.
            </p>
          </div>
        </div>
        {remote.error && (
          <ErrorNotice message={remote.error} retry={remote.refresh} />
        )}{" "}
        {suggestionId && !suggestion.data ? (suggestion.error ? <ErrorNotice message={suggestion.error} retry={suggestion.refresh}/> : <p role="status">Checking the AI proposal…</p>) : row && original && !row.stale && row.state === "open" && validSuggestion ? (
          <>
            <details className="opening-original">
              <summary>{original.name} · Original conditions</summary>
              <dl className="journey-mini-terms">
                <div>
                  <dt>Gives up to</dt>
                  <dd>
                    <Lots items={original.give} />
                  </dd>
                </div>
                <div>
                  <dt>Needs at least</dt>
                  <dd>
                    <Lots items={original.need} />
                  </dd>
                </div>
              </dl>
              <Availability terms={original} />
            </details>
            <Composer
              key={`${row.version}:${target}:${suggestionId ?? "manual"}`}
              counter
              initial={candidate ? { name: original.name, ...candidate.terms } : original}
              draftKey={`im-in-if.counter.${id}.${row.version}.${target}${suggestionId ? `.ai.${suggestionId}.${suggestionIndex}` : ""}`}
              room={row.room}
              resources={[
                ...new Set(
                  row.members.flatMap((o) =>
                    [...o.give, ...o.need].map((l) => l.resource),
                  ),
                ),
              ]}
              close={() => {
                location.hash = openingUrl(id);
              }}
              save={async (payload) => {
                await api("openings/counter", {
                  ...payload,
                  id,
                  version: row.version,
                  target,
                });
                location.hash = openingUrl(id);
                return true;
              }}
            />
          </>
        ) : row ? (
          <ErrorNotice message="These conditions are no longer available. Return to the Opening to review its latest revision." />
        ) : (
          !remote.error && <p role="status">Loading conditions…</p>
        )}
      </main>
    </AppShell>
  );
}
