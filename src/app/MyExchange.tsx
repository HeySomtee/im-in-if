import type { TradeInbox } from "../server/trade-inbox";
import { TradeHandoff } from "./TradeHandoff";
import { InboxContext } from "./navigation";
import { draftPrefix, generalOfferDraftKey } from "./navigation";
import { useContext, useEffect, useState } from "react";
import type { Board } from "../server/store";
import { GlassPanel, Lots } from "../design/system";
import {
  AppShell,
  ErrorNotice,
  PageFooter,
  Pagination,
  SearchBox,
  fitUrl,
  roomUrl,
  updateQuery,
  useRemote,
} from "./navigation";
import { Arrow } from "./Journey";
import "./room-flow.css";

type LocalDraft = { title: string; href: string; kind: string };
function localDrafts(): LocalDraft[] {
  const result: LocalDraft[] = [];
  try {
    for (
      let index = 0;
      index < Math.min(localStorage.length, 500) && result.length < 8;
      index++
    ) {
      const storedKey = localStorage.key(index);
      if (!storedKey?.startsWith(draftPrefix())) continue;
      const key = storedKey.slice(draftPrefix().length);
      if (
        !key ||
        !(
          key === generalOfferDraftKey ||
          key === "im-in-if.room-draft" ||
          key.startsWith("im-in-if.if-draft.")
        )
      )
        continue;
      try {
        const draft = JSON.parse(localStorage.getItem(storedKey) ?? "null");
        if (!draft || typeof draft !== "object") continue;
        const title =
          (typeof draft.name === "string" ? draft.name.trim() : "") ||
          [draft.give?.[0]?.resource, draft.need?.[0]?.resource]
            .filter((item) => typeof item === "string" && item.trim())
            .join(" for ")
            .slice(0, 80);
        const hasTerms = ["give", "need"].some(
          (side) =>
            Array.isArray(draft[side]) &&
            draft[side].some(
              (row: { resource?: unknown }) =>
                typeof row?.resource === "string" && row.resource.trim(),
            ),
        );
        if (!title && !hasTerms) continue;
        result.push({
          title: title || "Untitled offer",
          href:
            key === generalOfferDraftKey
              ? "#new-if"
              : key === "im-in-if.room-draft"
                ? "#rooms/new"
                : `${roomUrl(key.slice("im-in-if.if-draft.".length))}/new-if`,
          kind: key === "im-in-if.room-draft" ? "Room draft" : "Offer draft",
        });
      } catch {
        /* A malformed local draft must not break your work. */
      }
    }
  } catch {
    /* Storage can be disabled; persisted work remains available. */
  }
  return result;
}
export function MyExchange({ params }: { params: URLSearchParams }) {
  const tab =
    params.get("tab") === "agreements"
      ? "history"
      : ["fits", "history"].includes(params.get("tab") ?? "")
        ? params.get("tab")!
        : "ifs";
  const q = params.get("q") ?? "";
  const remote = useRemote<Board>(
    `activity?${new URLSearchParams({ q, offset: params.get("offset") ?? "0", agreementOffset: params.get("agreementOffset") ?? "0", matches: tab === "history" ? "0" : "1" })}`,
    5000,
  );
  const overview = useContext(InboxContext);
  const updatesOffset = Number(params.get("updatesOffset") ?? 0);
  const updatesPage = useRemote<TradeInbox>(
    updatesOffset ? "trade-inbox?offset=" + updatesOffset : null,
    10000,
  );
  const updates = updatesOffset ? updatesPage : overview;
  const board = remote.data;
  const [drafts, setDrafts] = useState(localDrafts);
  useEffect(() => {
    const refresh = () => setDrafts(localDrafts());
    addEventListener("focus", refresh);
    addEventListener("storage", refresh);
    return () => {
      removeEventListener("focus", refresh);
      removeEventListener("storage", refresh);
    };
  }, []);
  const offers =
    board?.page.ids.flatMap((id) => {
      const order = board.orders.find((item) => item.id === id);
      return order ? [order] : [];
    }) ?? [];
  const roomName = (id: string) =>
    board?.rooms.find((room) => room.id === id)?.name ?? "Exchange room";
  const fits =
    board?.fits.filter(
      (fit) => !updates?.data?.items.some((item) => item.fit === fit.id),
    ) ?? [];
  const firstFit =
    board?.fits.find((fit) => !fit.voters.includes(board.actor)) ??
    board?.fits[0];
  const fitRoom =
    firstFit &&
    board?.orders.find(
      (order) =>
        firstFit.orders.includes(order.id) && order.actor === board.actor,
    )?.room;
  const next = updates?.data?.total
    ? null
    : firstFit && fitRoom
      ? {
          title: firstFit.voters.includes(board!.actor)
            ? "Waiting for approvals."
            : "A Fit is ready.",
          body: "Review the exact transfers and follow everyone’s response.",
          href: fitUrl(fitRoom, firstFit.id),
          label: "Open proposed trade",
        }
      : offers.length
        ? {
            title: "Bring the next participant.",
            body: "Share your room with someone who could complete the trade.",
            href: roomUrl(offers[0].room),
            label: "Open my room",
          }
        : null;
  const showSidebar = tab === "ifs" && (!!next || drafts.length > 0);
  return (
    <AppShell personal>
      <main className="app-page journey-page">
        <div className="app-heading">
          <div>
            <h1>My trades</h1>
            <p>Your next move, and everything you’ve agreed.</p>
          </div>
          <div className="my-trade-actions">
            <a className="ui-action" href="#rooms?mine=1">
              My rooms
            </a>
            <a className="ui-action ui-primary" href="#new-if">
              Make an offer <Arrow />
            </a>
          </div>
        </div>
        <nav className="app-tabs journey-tabs" aria-label="My trades sections">
          {(["ifs", "fits", "history"] as const).map((value) => (
            <a
              key={value}
              href={`#me${value === "ifs" ? "" : `?tab=${value}`}`}
              aria-current={tab === value ? "page" : undefined}
            >
              {value === "ifs"
                ? "My offers"
                : value === "fits"
                  ? "Activity"
                  : "History"}
              {board && (
                <span>
                  {value === "ifs"
                    ? board.page.total
                    : value === "history"
                      ? board.agreementPage.total
                      : updates?.data?.total || ""}
                </span>
              )}
            </a>
          ))}
        </nav>
        {remote.error && (
          <ErrorNotice message={remote.error} retry={remote.refresh} />
        )}
        {updates?.error && tab !== "history" && (
          <ErrorNotice message={updates.error} retry={updates.refresh} />
        )}
        {tab === "ifs" && updates?.data && (
          <TradeHandoff inbox={updates.data} compact />
        )}
        {!board && !remote.error && (
          <div className="journey-loading" role="status">
            Loading your trades…
            <i />
            <i />
            <i />
          </div>
        )}
        {board && (
          <div
            className={`journey-layout${showSidebar ? "" : " is-full-width"}`}
          >
            <section
              className="journey-work"
              aria-label={
                tab === "ifs"
                  ? "Your open offers"
                  : tab === "fits"
                    ? "Trade activity"
                    : "Trade history"
              }
            >
              {tab !== "history" && (!!q || board.page.total > 0) && (
                <SearchBox
                  label="Search your offers"
                  placeholder="Find an offer or item…"
                  value={q}
                  onSearch={(q) => updateQuery({ q, offset: 0 })}
                />
              )}
              {tab === "ifs" ? (
                offers.length ? (
                  <>
                    <div className="journey-list-heading">
                      <h2>Open offers</h2>
                      <span>Across all rooms</span>
                    </div>
                    <ul className="journey-offer-list">
                      {offers.map((order) => (
                        <li key={order.id}>
                          <div className="journey-offer-title">
                            <div>
                              <h3>{order.name}</h3>
                              <a href={roomUrl(order.room)}>
                                {roomName(order.room)}
                              </a>
                            </div>
                            <span className="journey-state">Open</span>
                          </div>
                          <dl className="journey-mini-terms">
                            <div>
                              <dt>I give up to</dt>
                              <dd>
                                <Lots items={order.give} />
                              </dd>
                            </div>
                            <div>
                              <dt>I want at least</dt>
                              <dd>
                                <Lots items={order.need} />
                              </dd>
                            </div>
                          </dl>
                          <div className="journey-offer-foot">
                            <span>
                              {order.until
                                ? `Until ${new Date(order.until).toLocaleDateString()}`
                                : "Open until agreed or withdrawn"}
                            </span>
                            <a className="ui-action" href={roomUrl(order.room)}>
                              Open room <Arrow />
                            </a>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <div className="journey-empty">
                    <h2>{q ? "No offers match." : "What would you trade?"}</h2>
                    <p>
                      {q
                        ? "Try another title or item."
                        : "Start with what you can give and what you’d like in return."}
                    </p>
                    {q ? (
                      <a className="ui-action" href="#me">
                        Clear search
                      </a>
                    ) : (
                      <a className="ui-action ui-primary" href="#new-if">
                        Make an offer <Arrow />
                      </a>
                    )}
                  </div>
                )
              ) : tab === "fits" ? (
                <>
                  <div className="journey-list-heading">
                    <h2>Needs your attention</h2>
                    <span>Updates live</span>
                  </div>
                  {updates?.data && <TradeHandoff inbox={updates.data} />}
                  {!!fits.length && (
                    <>
                      <div className="journey-list-heading">
                        <h2>Other suggested Fits</h2>
                      </div>
                      <ul className="journey-fit-list">
                        {fits.map((fit) => {
                          const own = board.orders.find(
                            (order) =>
                              fit.orders.includes(order.id) &&
                              order.actor === board.actor,
                          );
                          if (!own) return null;
                          const waiting = fit.voters.includes(board.actor);
                          return (
                            <li key={fit.id}>
                              <div>
                                <span className="journey-state">
                                  {waiting
                                    ? "Waiting for approvals"
                                    : "Ready to review"}
                                </span>
                                <h3>{own.name}</h3>
                                <p>
                                  {fit.orders.length} participants ·{" "}
                                  {fit.voters.length} approved
                                  {fit.fee ? " · Fiber payment" : ""}
                                </p>
                                <p>
                                  {fit.orders
                                    .filter((id) => id !== own.id)
                                    .map(
                                      (id) =>
                                        board.orders.find(
                                          (order) => order.id === id,
                                        )?.name,
                                    )
                                    .filter(Boolean)
                                    .join(" + ")}
                                </p>
                              </div>
                              <a
                                className={`ui-action${waiting ? "" : " ui-primary"}`}
                                href={fitUrl(own.room, fit.id)}
                              >
                                {waiting ? "View approvals" : "Review Fit"}{" "}
                                <Arrow />
                              </a>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                  {!fits.length && !updates?.data?.total && (
                    <div className="journey-empty">
                      <h3>You’re up to date.</h3>
                      <p>
                        {offers.length
                          ? "Your offers remain open. New proposals and responses will appear here."
                          : "Publish an offer to find a trade. Saved agreements are in History."}
                      </p>
                      <a
                        className="ui-action"
                        href={offers[0] ? roomUrl(offers[0].room) : "#new-if"}
                      >
                        {offers[0] ? "Open my room" : "Make an offer"} <Arrow />
                      </a>
                    </div>
                  )}
                  {board.truncated && (
                    <p className="live-note">
                      More combinations may exist beyond this search.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <div className="journey-list-heading">
                    <h2>Trade history</h2>
                    <span>{board.agreementPage.total} saved</span>
                  </div>
                  <p className="journey-explanation">
                    Your agreed terms, payment receipts and handover records.
                    Open a trade to see its current completion status.
                  </p>
                  {board.agreements.length ? (
                    <ul className="journey-fit-list journey-history-list">
                      {board.agreements.map((agreement) => {
                        const own = agreement.members.find(
                          (order) => order.actor === board.actor,
                        );
                        if (!own) return null;
                        return (
                          <li key={agreement.fit.id}>
                            <div className="journey-history-date">
                              <time dateTime={agreement.acceptedAt}>
                                {new Date(
                                  agreement.acceptedAt,
                                ).toLocaleDateString(undefined, {
                                  day: "numeric",
                                  month: "short",
                                })}
                              </time>
                              <span>Agreement saved</span>
                            </div>
                            <div>
                              <h3>{own.name}</h3>
                              <p>
                                {agreement.members.length} participants ·{" "}
                                {roomName(own.room)}
                              </p>
                            </div>
                            <a
                              className="ui-action"
                              href={fitUrl(own.room, agreement.fit.id)}
                            >
                              Open trade <Arrow />
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <div className="journey-empty">
                      <h3>Your first agreement will appear here.</h3>
                      <p>
                        Each trade keeps its approved terms, receipts and
                        completion together.
                      </p>
                      <a className="ui-action" href="#me?tab=fits">
                        View activity <Arrow />
                      </a>
                    </div>
                  )}
                </>
              )}
              <Pagination
                scope={tab === "fits" ? "Your offers searched" : undefined}
                {...(tab === "history" ? board.agreementPage : board.page)}
                disabled={remote.loading}
                change={(offset) =>
                  updateQuery(
                    tab === "history"
                      ? { agreementOffset: offset }
                      : { offset },
                  )
                }
              />
            </section>
            {showSidebar && (
              <aside className="journey-sidebar" aria-label="Your next move">
                {next && (
                  <GlassPanel label="Continue your exchange">
                    <div className="journey-side-content">
                      <h2>{next.title}</h2>
                      <p>{next.body}</p>
                      <a className="ui-action ui-primary" href={next.href}>
                        {next.label} <Arrow />
                      </a>
                    </div>
                  </GlassPanel>
                )}
                {drafts.length > 0 && (
                  <section className="journey-drafts" aria-label="Saved drafts">
                    <h2>Pick up a draft</h2>
                    <ul>
                      {drafts.map((draft) => (
                        <li key={draft.href}>
                          <a href={draft.href}>
                            <div>
                              <strong>{draft.title}</strong>
                              <span>{draft.kind} · this browser</span>
                            </div>
                            <Arrow />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </aside>
            )}
          </div>
        )}
        <PageFooter />
      </main>
    </AppShell>
  );
}
