import type { TradeInbox } from "../server/trade-inbox";
import { TradeHandoff } from "./TradeHandoff";
import { inspectProposal } from "../matching/proposal";
import { useEffect, useRef, useState } from "react";
import type { Board } from "../server/store";
import { checkoutTransfers, TREASURY } from "../matching/checkout";
import type { Fit, Order } from "../matching/model";
import { CKB_RESOURCE, fitMembers } from "../matching/fee";
import { Action, GlassPanel, Lots, LotAmount } from "../design/system";
import { TradeDialog } from "./TradeDialog";
import { notify } from "./Feedback";
import { FiberPayments } from "./FiberPayments";
import { ExchangeCanvas } from "./ExchangeCanvas";
import { OfferTranslation } from "./OfferTranslation";
import { FitJourney, PostedNotice, RoomStart, ShareRoom } from "./Journey";
import {
  AppShell,
  ErrorNotice,
  PageFooter,
  Pagination,
  SearchBox,
  api,
  fitUrl,
  readDraft,
  roomUrl,
  updateQuery,
  useRemote,
  writeDraft,
} from "./navigation";
import "./room-flow.css";

function Transfers({ fit, orders }: { fit: Fit; orders: Order[] }) {
  const names = new Map(
    orders.map((order) => {
      const repeated = orders.some(
        (other) => other.id !== order.id && other.name === order.name,
      );
      return [
        order.id,
        repeated ? `${order.name} · ${order.id.slice(0, 6)}` : order.name,
      ];
    }),
  );
  return (
    <ol className="live-transfers">
      {checkoutTransfers(fit).map((leg, i) => (
        <li key={`${leg.from}-${leg.to}-${leg.resource}`}>
          <span className="live-leg">{String(i + 1).padStart(2, "0")}</span>
          <div>
            <span>
              {names.get(leg.from)} <span aria-label="to">→</span>{" "}
              {leg.to === TREASURY
                ? "Treasury fee reservation"
                : names.get(leg.to)}
            </span>
            <strong>{<LotAmount lot={leg} />}</strong>
          </div>
        </li>
      ))}
    </ol>
  );
}
function FeeQuote({ fit, orders }: { fit: Fit; orders: Order[] }) {
  return (
    fit.fee && (
      <div className="room-fee-summary">
        <p>
          CKB recipient:{" "}
          {orders.find((order) => order.id === fit.fee!.recipient)?.name}
        </p>
        <dl className="live-fee-quote">
          <div>
            <dt>Gross payout</dt>
            <dd>
              <LotAmount
                lot={{ resource: fit.fee.resource, quantity: fit.fee.gross }}
              />
            </dd>
          </div>
          <div>
            <dt>Success fee</dt>
            <dd>
              <LotAmount
                lot={{ resource: fit.fee.resource, quantity: fit.fee.amount }}
              />
            </dd>
          </div>
          <div>
            <dt>Net payout</dt>
            <dd>
              <LotAmount
                lot={{ resource: fit.fee.resource, quantity: fit.fee.net }}
              />
            </dd>
          </div>
        </dl>
      </div>
    )
  );
}
function savedProposal(room: string): string[] | null {
  const saved = readDraft<unknown>(`im-in-if.proposal.${room}`, () => null);
  return Array.isArray(saved) &&
    saved.length <= 24 &&
    saved.every((id) => typeof id === "string" && id.length <= 64)
    ? [...new Set(saved)]
    : null;
}
export function Workspace({
  room,
  fitId,
  params,
}: {
  room: string;
  fitId?: string;
  params: URLSearchParams;
}) {
  const [draft, setDraft] = useState(() =>
    fitId ? fitMembers(fitId) : (savedProposal(room) ?? []),
  );
  const [proposalLoaded, setProposalLoaded] = useState(() => !!fitId);
  const [proposalVersion, setProposalVersion] = useState(0);
  const [selected, setSelected] = useState("");
  const [map, setMap] = useState(true);
  const [paymentStatus, setPaymentStatus] = useState("");
  const [withdraw, setWithdraw] = useState<Order | null>(null);
  const checkout = useRef<HTMLDivElement>(null);
  const decision = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const inspector = useRef<HTMLElement>(null);
  const restoreDraftFocus = useRef<string | null>(null);
  const q = params.get("q") ?? "",
    mine = params.get("mine") === "1";
  const tab =
    params.get("tab") === "agreements"
      ? "history"
      : ["fits", "history"].includes(params.get("tab") ?? "")
        ? params.get("tab")!
        : "offers";
  const query = new URLSearchParams({
    room,
    proposal: [...draft].sort().join("~"),
    q,
    offset: params.get("offset") ?? "0",
    mine: mine ? "1" : "0",
    agreementOffset: params.get("agreementOffset") ?? "0",
    matches: fitId || tab === "history" ? "0" : "1",
  });
  const remote = useRemote<Board>(`board?${query}`, 5000),
    board = remote.data;
  const updates = useRemote<TradeInbox>(
    !fitId ? "trade-inbox?" + new URLSearchParams({ room }) : null,
    10000,
  );
  useEffect(() => {
    if (!proposalLoaded && board) {
      const saved = savedProposal(room);
      const migrationKey = `im-in-if.prepared-proposal.${room}.v1`;
      if (board.room?.example && !readDraft(migrationKey, () => false)) {
        if (!saved?.length) {
          setDraft(board.room.example.initialProposal);
          setSelected(board.room.example.contribution);
        }
        writeDraft(migrationKey, true);
      }
      setProposalLoaded(true);
    }
  }, [board, proposalLoaded, room]);
  useEffect(() => {
    if (!fitId && proposalLoaded)
      writeDraft(`im-in-if.proposal.${room}`, draft);
  }, [room, draft, fitId, proposalLoaded]);
  const orders = board?.orders ?? [];
  const recorded = board?.selectedAgreement;
  const agreement =
    recorded && (!fitId || recorded.fit.id === fitId) ? recorded : null;
  const members =
    agreement?.members ?? orders.filter((o) => draft.includes(o.id));
  const fit = !agreement ? (board?.proposal ?? null) : null;
  const serverFit =
    fit && board?.proposal?.id === fit.id ? board.proposal : null;
  const reviewedFit = agreement?.fit ?? fit;
  const hasPayment =
    reviewedFit?.transfers.some(
      (leg) =>
        leg.resource === CKB_RESOURCE || leg.resource.startsWith("fiber:"),
    ) ?? false;
  const isParticipant =
    !!board && members.some((order) => order.actor === board.actor);
  const example = members.some((o) => o.actor.startsWith("sample-"));
  const mixed = example && members.some((o) => !o.actor.startsWith("sample-"));
  const votes = serverFit?.voters ?? [];
  const visible =
    board?.page.ids.flatMap((id) => {
      const o = orders.find((o) => o.id === id);
      return o ? [o] : [];
    }) ?? [];
  const posted = orders.find(
    (order) =>
      order.id === params.get("posted") && order.actor === board?.actor,
  );
  const current =
    orders.find((o) => o.id === selected) ?? visible[0] ?? members[0];
  const gaps = inspectProposal(members).gaps,
    missing = draft.length !== members.length;
  const disabled = pending || !!remote.error || !board;
  const prepared = board?.room?.example;
  const lastExampleOffer =
    prepared &&
    tab === "offers" &&
    !mine &&
    !q &&
    !fitId &&
    draft.length === prepared.initialProposal.length &&
    prepared.initialProposal.every((id) => draft.includes(id))
      ? orders.find((order) => order.id === prepared.contribution)
      : undefined;
  const emptyRoom =
    !!board?.room &&
    !fitId &&
    tab === "offers" &&
    board.page.total === 0 &&
    !q &&
    !mine &&
    !draft.length;
  useEffect(() => {
    if (!board || !restoreDraftFocus.current) return;
    const key = restoreDraftFocus.current;
    restoreDraftFocus.current = null;
    if (document.activeElement === document.body) {
      document
        .querySelector<HTMLElement>(`[data-draft-control="${CSS.escape(key)}"]`)
        ?.focus({ preventScroll: true });
    }
  }, [board]);
  async function mutate(path: string, data: unknown) {
    if (pending) return;
    setPending(true);
    setError("");
    setNotice("");
    try {
      await api(path, data);
      notify(
        path === "approve"
          ? "Your approval is saved."
          : "Your IF was withdrawn.",
        "success",
      );
      setWithdraw(null);
    } catch (err) {
      setError((err as Error).message);
      notify((err as Error).message, "error");
    } finally {
      setPending(false);
      remote.refresh();
    }
  }
  function changeDraft(order: Order, control: string) {
    if (fitId || agreement || disabled) return;
    const removing = draft.includes(order.id);
    if (!removing && draft.length >= 24) return;
    restoreDraftFocus.current = control;
    setDraft((ids) =>
      removing ? ids.filter((id) => id !== order.id) : [...ids, order.id],
    );
    setSelected(order.id);
    setNotice("");
    if (removing)
      notify(
        "Removed from your draft. The offer stays in the room.",
        "success",
      );
  }
  function resetDraft(ids: string[], control: string) {
    restoreDraftFocus.current = control;
    setDraft(ids);
    setSelected(ids.length && prepared ? prepared.contribution : "");
    setProposalVersion((version) => version + 1);
    setNotice("");
  }
  function inspect(id: string) {
    setSelected(id);
    if (innerWidth <= 760)
      requestAnimationFrame(() => {
        inspector.current?.focus();
        inspector.current?.scrollIntoView({
          block: "start",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        });
      });
  }
  const proposalStatus = agreement ? (
    "Agreement recorded"
  ) : fit ? (
    "Fit ready to review"
  ) : missing ? (
    "An IF is no longer available"
  ) : mixed ? (
    "Examples cannot connect to real offers"
  ) : gaps.length ? (
    <>
      <Lots items={gaps} /> still needed
    </>
  ) : members.length < 2 ? (
    "Connect at least two participants"
  ) : (
    "Conditions do not form one valid Fit"
  );

  const complete = paymentStatus === "Exchange complete";
  function continueTrade() {
    checkout.current?.scrollIntoView({
      block: "start",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
    checkout.current?.focus({ preventScroll: true });
  }
  function reviewDecision() {
    decision.current?.scrollIntoView({
      block: "start",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
    decision.current?.focus({ preventScroll: true });
  }
  return (
    <AppShell
      fitKnown={!!board && proposalLoaded}
      fitValid={!!fit}
      proposalKey={`${room}:${fitId ?? proposalVersion}`}
    >
      <main className="cp-desk app-room">
        <a className="app-back" href={fitId ? roomUrl(room) : "#rooms"}>
          {fitId ? "Back to room" : "Search rooms"}
        </a>
        <div className="cp-room-heading live-heading">
          <div>
            <h1>
              {fitId
                ? complete
                  ? "Exchange complete."
                  : agreement
                    ? "Your trade agreement"
                    : "Review this Fit."
                : (board?.room?.name ?? "Exchange room")}
            </h1>
            <p>
              {fitId
                ? board?.room?.name
                : board?.room?.description ||
                  "Offers become a Fit when everyone gets what they need."}
            </p>
          </div>
          {fitId && agreement && isParticipant ? (
            <Action primary onClick={continueTrade}>
              {complete ? "View receipts" : "Continue trade"}
            </Action>
          ) : (
            fitId &&
            fit && (
              <Action primary onClick={reviewDecision}>
                Review decision
              </Action>
            )
          )}
          {!fitId && !emptyRoom && (
            <div className="journey-room-actions">
              <ShareRoom room={room} name={board?.room?.name ?? "this room"} />
              <a
                className={
                  updates.data?.attention ? "ui-action" : "ui-action ui-primary"
                }
                href={`${roomUrl(room)}/new-if`}
              >
                Make an offer
              </a>
            </div>
          )}
        </div>
        {(remote.error || error) && (
          <ErrorNotice
            message={error || remote.error}
            retry={() => {
              setError("");
              remote.refresh();
            }}
          />
        )}
        {notice && (
          <p className="live-notice" role="status">
            {notice}
          </p>
        )}
        {!board && !remote.error && (
          <p className="app-loading" role="status">
            Loading the exchange…
          </p>
        )}
        {board && (
          <>
            {updates.data && !fitId && tab === "offers" && (
              <TradeHandoff inbox={updates.data} compact />
            )}
            {updates.error && !fitId && (
              <ErrorNotice message={updates.error} retry={updates.refresh} />
            )}
            {posted && !updates.data?.total && board.room && !fitId && (
              <PostedNotice order={posted} room={board.room} />
            )}
            {prepared &&
              (example || !draft.length) &&
              tab === "offers" &&
              !fitId && (
                <div className="journey-example">
                  <div>
                    <strong>
                      {fit
                        ? "These example offers make a Fit."
                        : "One offer can unlock the trade."}
                    </strong>
                    <p>
                      {mixed ? (
                        "Real offers match other real offers."
                      ) : gaps.length ? (
                        <>
                          Still needed: <Lots items={gaps} />.{" "}
                        </>
                      ) : fit ? (
                        "Everyone can get what they asked for. "
                      ) : (
                        "Connect the practice offers to explore a Fit. "
                      )}
                      Practice offers cannot approve or pay.
                    </p>
                  </div>
                  <div className="journey-example-actions">
                    {lastExampleOffer && (
                      <Action
                        primary
                        data-draft-control="example"
                        disabled={disabled}
                        onClick={() => changeDraft(lastExampleOffer, "example")}
                      >
                        Connect final offer
                      </Action>
                    )}
                    {fit && (
                      <a
                        className="ui-action ui-primary"
                        data-draft-control="example"
                        href={fitUrl(room, fit.id)}
                      >
                        Review example Fit
                      </a>
                    )}
                    <Action
                      data-draft-control="reset"
                      onClick={() =>
                        resetDraft(prepared.initialProposal, "reset")
                      }
                    >
                      Reset example
                    </Action>
                  </div>
                </div>
              )}
            {!fitId && (
              <>
                <nav className="app-tabs" aria-label="Room sections">
                  {(["offers", "fits", "history"] as const).map((value) => (
                    <a
                      key={value}
                      href={`${roomUrl(room)}${value === "offers" ? "" : `?tab=${value}`}`}
                      aria-current={tab === value ? "page" : undefined}
                    >
                      {value === "offers"
                        ? "Offers"
                        : value === "fits"
                          ? "Suggested Fits"
                          : "History"}
                    </a>
                  ))}
                </nav>
                {tab !== "history" && (
                  <div className="app-offer-search">
                    <SearchBox
                      label="Search offers"
                      placeholder="Find an offer or item…"
                      value={q}
                      onSearch={(q) => updateQuery({ q, offset: 0 })}
                    />
                    <label className="app-mine">
                      <input
                        type="checkbox"
                        checked={mine}
                        onChange={(e) =>
                          updateQuery({
                            mine: e.target.checked ? "1" : "",
                            offset: 0,
                          })
                        }
                      />{" "}
                      My IFs
                    </label>
                  </div>
                )}
              </>
            )}
            {fitId ? (
              !agreement && (!fit || fit.id !== fitId) ? (
                <div className="app-empty">
                  <h2>This Fit is no longer available.</h2>
                  <p>
                    An offer expired, changed or joined another trade. No new
                    approval was recorded.
                  </p>
                  <a className="ui-action" href={roomUrl(room)}>
                    Return to offers
                  </a>
                </div>
              ) : (
                <>
                  <FitJourney
                    agreed={!!agreement}
                    approvals={votes.length}
                    participants={members.length}
                    hasPayment={hasPayment}
                    participant={isParticipant}
                    completed={complete}
                    status={paymentStatus}
                  />
                  <div className="cp-layout live-layout app-fit-review">
                    <section
                      className="cp-offer-area room-review-board"
                      aria-label="Trade board"
                    >
                      <div className="cp-area-toolbar">
                        <h2>
                          {complete
                            ? "Completed exchange"
                            : agreement
                              ? "Agreed connections"
                              : "Proposed connections"}
                        </h2>
                        <span>{members.length} participants</span>
                      </div>
                      <ExchangeCanvas
                        agreed={!!agreement}
                        completed={complete}
                        orders={members}
                        fit={reviewedFit}
                        selected={current?.id ?? ""}
                        onSelect={setSelected}
                      />
                      {agreement && isParticipant ? (
                        <div
                          className="room-checkout"
                          ref={checkout}
                          tabIndex={-1}
                          aria-label="Payment and completion"
                        >
                          <FiberPayments
                            agreementId={agreement.fit.id}
                            onStatus={setPaymentStatus}
                          />
                        </div>
                      ) : (
                        <div className="room-board-next">
                          <strong>
                            {agreement
                              ? "Agreement saved"
                              : votes.includes(board.actor)
                                ? "Waiting for the other participants"
                                : "Review the exact transfers"}
                          </strong>
                          <p>
                            {agreement
                              ? "Participants can open their payment and handover steps from this agreement."
                              : votes.includes(board.actor)
                                ? "Your approval is saved. You can leave and resume from My trades."
                                : "Each line shows what moves between participants. Approval is separate from payment."}
                          </p>
                          <div className="room-participants">
                            {members.map((order) => (
                              <span
                                key={order.id}
                                data-approved={
                                  !!agreement || votes.includes(order.actor)
                                }
                              >
                                <svg
                                  width="16"
                                  height="16"
                                  viewBox="0 0 20 20"
                                  fill="none"
                                  stroke="currentColor"
                                  aria-hidden="true"
                                >
                                  {agreement || votes.includes(order.actor) ? (
                                    <path d="m4 10 4 4 8-8" />
                                  ) : (
                                    <circle cx="10" cy="10" r="5" />
                                  )}
                                </svg>
                                {order.name}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </section>
                    <GlassPanel label="Fit approval">
                      <section className="live-inspector-content">
                        <div className="live-inspector-heading">
                          <h2>
                            {complete
                              ? "Every step recorded."
                              : agreement
                                ? "Everyone agreed."
                                : "Your terms, together."}
                          </h2>
                          <p>
                            {agreement
                              ? "These transfers are saved for every participant."
                              : "Check each transfer. Your IF commits when everyone approves."}
                          </p>
                        </div>
                        <Transfers fit={reviewedFit!} orders={members} />
                        <FeeQuote fit={reviewedFit!} orders={members} />
                        {(!agreement || isParticipant) && <OfferTranslation offers={members} agreement={agreement?.fit.id} />}
                        {(reviewedFit?.from || reviewedFit?.until) && (
                          <p className="live-note">
                            {reviewedFit.from && (
                              <>
                                Starts{" "}
                                {new Date(reviewedFit.from).toLocaleString()}
                                .{" "}
                              </>
                            )}
                            {reviewedFit.until && (
                              <>
                                Expires{" "}
                                {new Date(reviewedFit.until).toLocaleString()}.
                              </>
                            )}
                          </p>
                        )}
                        <div
                          className="room-decision"
                          ref={decision}
                          tabIndex={-1}
                          aria-label="Your approval decision"
                        >
                          <h3>
                            {agreement
                              ? "Participant approvals"
                              : "Your approval"}
                          </h3>
                          <ul className="live-voters">
                            {members.map((order) => (
                              <li key={order.id}>
                                <span>{order.name}</span>
                                <span>
                                  {agreement || votes.includes(order.actor)
                                    ? "Approved"
                                    : "Waiting"}
                                </span>
                              </li>
                            ))}
                          </ul>
                          {!agreement ? (
                            <>
                              <Action
                                primary
                                disabled={
                                  disabled ||
                                  example ||
                                  !isParticipant ||
                                  votes.includes(board.actor) ||
                                  !serverFit ||
                                  serverFit.id !== fitId
                                }
                                onClick={() =>
                                  void mutate("approve", { id: fitId })
                                }
                              >
                                {example
                                  ? "Practice trade"
                                  : pending
                                    ? "Saving approval…"
                                    : votes.includes(board.actor)
                                      ? "Approval saved"
                                      : isParticipant
                                        ? "Approve exact transfers"
                                        : "Participants only"}
                              </Action>
                              <p className="live-note">
                                {example
                                  ? "Create your own offer to trade with real people."
                                  : votes.includes(board.actor)
                                    ? "Waiting for the remaining approvals. This page updates live."
                                    : "Each participant approves independently in My trades."}
                              </p>
                              {example && (
                                <a className="ui-action" href="#new-if">
                                  Make my own offer
                                </a>
                              )}
                            </>
                          ) : (
                            isParticipant && (
                              <Action primary onClick={continueTrade}>
                                {complete
                                  ? "View receipts"
                                  : hasPayment
                                    ? "Continue to payment"
                                    : "Confirm handover"}
                              </Action>
                            )
                          )}
                        </div>
                        <div className="live-inspector-bottom">
                          <div>
                            <span>
                              {hasPayment
                                ? "Fiber payments"
                                : "Physical handover"}
                            </span>
                            <span>
                              {complete
                                ? "Recorded"
                                : !agreement
                                  ? "After approval"
                                  : isParticipant
                                    ? paymentStatus || "Loading current status…"
                                    : "Participants only"}
                            </span>
                          </div>
                        </div>
                      </section>
                    </GlassPanel>
                  </div>
                </>
              )
            ) : tab === "offers" && agreement ? (
              <section className="room-agreed-resume">
                <div>
                  <h2>This draft became an agreement.</h2>
                  <p>Open the saved trade to continue payment or handover.</p>
                </div>
                <a
                  className="ui-action ui-primary"
                  href={fitUrl(room, agreement.fit.id)}
                >
                  Continue trade
                </a>
                <Action onClick={() => resetDraft([], "clear")}>
                  Start a new draft
                </Action>
              </section>
            ) : emptyRoom && board.room ? (
              <RoomStart
                room={board.room}
                hasAgreements={board.agreementPage.total > 0}
              />
            ) : tab === "offers" ? (
              <div className="cp-layout live-layout room-offer-workspace">
                <section className="cp-offer-area" aria-label="Exchange board">
                  <div className="cp-area-toolbar">
                    <div className="cp-segment">
                      <button aria-pressed={map} onClick={() => setMap(true)}>
                        Connections
                      </button>
                      <button aria-pressed={!map} onClick={() => setMap(false)}>
                        Offers only
                      </button>
                    </div>
                    <span className="cp-offer-count">
                      My draft · {members.length}
                    </span>
                  </div>
                  {map && (
                    <ExchangeCanvas
                      orders={members}
                      fit={fit}
                      selected={current?.id ?? ""}
                      onSelect={inspect}
                    />
                  )}
                  <div className="live-proposal-bar">
                    <span role="status">{proposalStatus}</span>
                    <button
                      data-draft-control="clear"
                      onClick={() => resetDraft([], "clear")}
                      disabled={pending || !draft.length}
                    >
                      Clear draft
                    </button>
                  </div>
                  <div className="cp-table-heading">
                    <h2>{mine ? "Your open offers" : "Open offers"}</h2>
                    <span>
                      {board.page.total.toLocaleString()}{" "}
                      {q ? "matching" : "available"}
                    </span>
                  </div>
                  {visible.length ? (
                    <div
                      className="live-ledger"
                      role="table"
                      aria-label="Stored conditional offers"
                    >
                      <div className="live-ledger-head" role="row">
                        <span role="columnheader">Offer</span>
                        <span role="columnheader">Gives up to</span>
                        <span role="columnheader">Needs at least</span>
                        <span role="columnheader">My draft</span>
                      </div>
                      {visible.map((order) => (
                        <div
                          role="row"
                          key={order.id}
                          className={`live-ledger-row${current?.id === order.id ? " is-selected" : ""}`}
                          onClick={(event) => {
                            if (
                              !(event.target as HTMLElement).closest(
                                "button,a,input",
                              )
                            )
                              inspect(order.id);
                          }}
                        >
                          <div role="cell">
                            <button
                              className="live-inspect-offer"
                              aria-pressed={current?.id === order.id}
                              onClick={() => inspect(order.id)}
                            >
                              {order.name}
                            </button>
                            <small>
                              {order.actor.startsWith("sample-")
                                ? "Example participant"
                                : order.actor === board.actor
                                  ? "Your IF"
                                  : "Participant"}
                              {!order.actor.startsWith("sample-") && (
                                <> · {order.id.slice(0, 6)}</>
                              )}
                            </small>
                          </div>
                          <div role="cell">
                            <Lots items={order.give} />
                          </div>
                          <div role="cell">
                            <Lots items={order.need} />
                          </div>
                          <div role="cell">
                            <button
                              className="live-connect"
                              disabled={
                                disabled ||
                                (!draft.includes(order.id) &&
                                  draft.length >= 24)
                              }
                              data-draft-control={"row-" + order.id}
                              aria-label={
                                draft.includes(order.id)
                                  ? `Remove ${order.name} from my draft`
                                  : `Add ${order.name} to my draft`
                              }
                              aria-pressed={draft.includes(order.id)}
                              onClick={() =>
                                changeDraft(order, "row-" + order.id)
                              }
                            >
                              {draft.includes(order.id) ? "Remove" : "Add"}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="live-empty">
                      <h2>
                        {q || mine
                          ? "No offers match."
                          : "No offers on this page."}
                      </h2>
                      <p>
                        {q || mine
                          ? "Try a different search or show all offers."
                          : "Say what you have and what you want in return."}
                      </p>
                      {q || mine ? (
                        <Action
                          onClick={() =>
                            updateQuery({ q: "", mine: "", offset: 0 })
                          }
                        >
                          Show all offers
                        </Action>
                      ) : (
                        <a
                          className="ui-action ui-primary"
                          href={`${roomUrl(room)}/new-if`}
                        >
                          Make an offer
                        </a>
                      )}
                    </div>
                  )}
                  <Pagination
                    {...board.page}
                    disabled={remote.loading}
                    change={(offset) => updateQuery({ offset })}
                  />
                  <div className="cp-table-footer">
                    <span>
                      {draft.length >= 24
                        ? "24-participant limit"
                        : "Only you see this draft"}
                    </span>
                    <span>Posting is free</span>
                  </div>
                </section>
                <GlassPanel label="Offer inspector">
                  <section
                    ref={inspector}
                    tabIndex={-1}
                    className="live-inspector-content"
                  >
                    {current ? (
                      <>
                        <div className="live-inspector-heading">
                          <h2>{current.name}</h2>
                          <p>
                            {current.actor.startsWith("sample-")
                              ? "Example participant"
                              : current.actor === board.actor
                                ? "Your IF"
                                : "Conditional offer"}
                          </p>
                        </div>
                        <dl className="live-terms">
                          <div>
                            <dt>Gives up to</dt>
                            <dd>
                              <Lots items={current.give} />
                            </dd>
                          </div>
                          <div>
                            <dt>Needs at least</dt>
                            <dd>
                              <Lots items={current.need} />
                            </dd>
                          </div>
                        </dl>
                        <OfferTranslation key={current.id} offers={[current]} />
                        {(current.from || current.until) && (
                          <p className="live-note">
                            Available{" "}
                            {current.from
                              ? new Date(current.from).toLocaleString()
                              : "now"}
                            {current.until
                              ? ` until ${new Date(current.until).toLocaleString()}`
                              : ""}
                            .
                          </p>
                        )}
                        <Action
                          data-draft-control="inspector"
                          onClick={() => changeDraft(current, "inspector")}
                          disabled={
                            disabled ||
                            (!draft.includes(current.id) && draft.length >= 24)
                          }
                        >
                          {draft.includes(current.id)
                            ? "Remove from my draft"
                            : "Add to my draft"}
                        </Action>
                      </>
                    ) : (
                      <div className="live-inspector-heading">
                        <h2>Inspect an offer.</h2>
                        <p>
                          Select a row to see its conditions and add it to your
                          private draft.
                        </p>
                      </div>
                    )}
                    {fit ? (
                      <a
                        className="ui-action ui-primary app-review-link"
                        href={fitUrl(room, fit.id)}
                      >
                        Review Fit
                      </a>
                    ) : (
                      <p className="live-note">
                        Connect offers until everyone gets what they need.
                      </p>
                    )}
                    {!example &&
                      !missing &&
                      members.some((order) => order.actor === board.actor) && (
                        <a
                          className="ui-action app-review-link"
                          href={`#openings/new?${new URLSearchParams({ room, members: draft.join("~") })}`}
                        >
                          Share Opening
                        </a>
                      )}
                    {current?.actor === board.actor && (
                      <Action
                        className="room-withdraw-action"
                        disabled={disabled}
                        onClick={() => {
                          setError("");
                          setWithdraw(current);
                        }}
                      >
                        Withdraw my offer
                      </Action>
                    )}
                    <div className="live-inspector-bottom">
                      <div>
                        <span>{proposalStatus}</span>
                      </div>
                      <div>
                        <span>Payment</span>
                        <span>After everyone approves</span>
                      </div>
                    </div>
                  </section>
                </GlassPanel>
              </div>
            ) : tab === "fits" ? (
              <section className="app-fit-list" aria-label="Suggested Fits">
                <p className="live-note">
                  {board.room?.example
                    ? "Practice offers match other examples. Real offers match real participants."
                    : "Compatible offers from this search page and across rooms."}{" "}
                  {board.truncated
                    ? "More Fits may exist beyond this search."
                    : ""}
                </p>
                {board.fits.length ? (
                  <ul>
                    {board.fits.map((candidate) => (
                      <li key={candidate.id}>
                        <a href={fitUrl(room, candidate.id)}>
                          <div>
                            <h2>
                              {candidate.orders
                                .map(
                                  (id) =>
                                    orders.find((order) => order.id === id)
                                      ?.name,
                                )
                                .join(" + ")}
                            </h2>
                            <p>
                              {candidate.orders.length} participants ·{" "}
                              {candidate.voters.length} approved
                              {candidate.fee ? " · Fiber payment" : ""}
                            </p>
                          </div>
                          <span className="ui-action">Review Fit</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="app-empty">
                    <h2>No Fit found yet.</h2>
                    <p>
                      Connect offers yourself or invite another participant.
                    </p>
                    <a className="ui-action" href={roomUrl(room)}>
                      Browse offers
                    </a>
                  </div>
                )}
                <Pagination
                  {...board.page}
                  scope="Offers searched"
                  disabled={remote.loading}
                  change={(offset) => updateQuery({ offset })}
                />
              </section>
            ) : (
              <section
                className="app-fit-list room-history"
                aria-label="Room history"
              >
                <p className="live-note">
                  Saved agreements, receipts and handovers. An agreement may
                  still need payment or completion.
                </p>
                {board.agreements.length ? (
                  <ul>
                    {board.agreements.map((item) => (
                      <li key={item.fit.id}>
                        <a href={fitUrl(room, item.fit.id)}>
                          <div>
                            <h2>
                              {item.members
                                .map((order) => order.name)
                                .join(" + ")}
                            </h2>
                            <p>
                              {item.members.length} participants · agreed{" "}
                              <time dateTime={item.acceptedAt}>
                                {new Date(item.acceptedAt).toLocaleString()}
                              </time>
                            </p>
                          </div>
                          <span className="ui-action">Open trade</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="app-empty">
                    <h2>Your room history starts here.</h2>
                    <p>
                      Agreements appear after everyone approves. Their payment
                      and handover records stay together.
                    </p>
                  </div>
                )}
                <Pagination
                  {...board.agreementPage}
                  disabled={remote.loading}
                  change={(agreementOffset) => updateQuery({ agreementOffset })}
                />
              </section>
            )}
          </>
        )}
        <PageFooter />
      </main>
      {withdraw && (
        <TradeDialog
          title="Withdraw your offer?"
          pending={pending}
          onClose={() => setWithdraw(null)}
        >
          <p>
            <strong>{withdraw.name}</strong> will leave the room for everyone.
            Pending trades using this offer will no longer complete.
          </p>
          {error && <ErrorNotice message={error} />}
          <div className="trade-dialog-actions">
            <Action disabled={pending} onClick={() => setWithdraw(null)}>
              Keep offer
            </Action>
            <Action
              primary
              disabled={pending}
              onClick={() => void mutate("withdraw", { id: withdraw.id })}
            >
              {pending ? "Withdrawing…" : "Withdraw offer"}
            </Action>
          </div>
        </TradeDialog>
      )}
    </AppShell>
  );
}
