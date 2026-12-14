import { useRef, useState } from "react";
import type { TradeInbox, TradeUpdate } from "../server/trade-inbox";
import { Action, Lots, LotAmount } from "../design/system";
import {
  ErrorNotice,
  Pagination,
  api,
  fitUrl,
  updateQuery,
} from "./navigation";
import { TradeDialog } from "./TradeDialog";
import { notify } from "./Feedback";
import "./trade-handoff.css";

function Update({ item }: { item: TradeUpdate }) {
  const [saving, setSaving] = useState(false),
    [error, setError] = useState(""),
    [review, setReview] = useState(false);
  const request = useRef(crypto.randomUUID());
  const { state, change } = item;
  const ownChange = state === "change" && change;
  const heading =
    state === "change"
      ? "One change makes the trade work"
      : state === "waiting-change"
        ? "Waiting for revised terms"
        : state === "review"
          ? "Ready for your review"
          : state === "counter"
            ? "A counteroffer needs your decision"
            : state === "approved"
              ? "Your approval is saved"
              : state === "agreement"
                ? "Continue your trade"
                : state === "sent"
                  ? "Proposal shared"
                  : state === "declined"
                    ? "Counteroffer declined"
                    : state === "waiting-counter"
                      ? "Waiting for a response"
                      : "You have a trade proposal";
  const opening = "#openings/" + encodeURIComponent(item.opening ?? "");
  const href =
    state === "counter"
      ? opening + "?" + new URLSearchParams({ counter: item.counter! })
      : item.fit && ["review", "approved", "agreement"].includes(state)
        ? fitUrl(item.room, item.fit)
        : opening;
  const label =
    state === "review"
      ? "Review Fit"
      : state === "approved"
        ? "View approvals"
        : state === "agreement"
          ? "Continue trade"
          : state === "counter"
            ? "Review counteroffer"
            : "Open proposal";
  async function adjust() {
    if (!ownChange || saving) return;
    setSaving(true);
    setError("");
    try {
      const result = await api<{ room: string; fit: string }>("trades/adjust", {
        owner: ownChange.owner,
        peer: ownChange.peer,
        resource: ownChange.after.resource,
        quantity: ownChange.after.quantity,
        requestId: request.current,
      });
      notify("Offer updated. Review the new Fit.", "success");
      location.hash = fitUrl(result.room, result.fit);
    } catch (err) {
      setError((err as Error).message);
      notify((err as Error).message, "error");
    } finally {
      setSaving(false);
    }
  }
  return (
    <li
      className={`trade-handoff-row${state === "agreement" ? " trade-resume-row" : ""}`}
    >
      <span className="trade-handoff-mark" aria-hidden="true">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
        >
          <path
            d={
              [
                "waiting-change",
                "waiting-counter",
                "approved",
                "sent",
              ].includes(state)
                ? "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0"
                : "M4 8h13m-4-4 4 4-4 4M20 16H7m4-4-4 4 4 4"
            }
          />
        </svg>
      </span>
      <div className="trade-handoff-copy">
        <h3>{heading}</h3>
        <strong className="trade-handoff-title">{item.title}</strong>
        {ownChange ? (
          <p>
            Offer <LotAmount lot={ownChange.after} /> to receive{" "}
            <LotAmount lot={ownChange.receive} />. Review before replacing your
            current terms.
          </p>
        ) : state === "waiting-change" && change ? (
          <p>
            You need <LotAmount lot={change.after} />. The other participant can
            revise their offer; updates appear here.
          </p>
        ) : item.gives?.length && state === "review" ? (
          <div className="trade-handoff-terms">
            <span>
              Give <Lots items={item.gives} />
            </span>
            <span>
              Get <Lots items={item.gets ?? []} />
            </span>
          </div>
        ) : (
          <p>
            {state === "approved"
              ? "The remaining participants still need to approve."
              : state === "sent"
                ? "Everyone included can find this proposal in My trades."
                : state === "declined"
                  ? "Your original offer remains open."
                  : state === "waiting-counter"
                    ? "The offer owner will review your terms."
                    : state === "counter"
                      ? "Compare the change with your original terms."
                      : state === "agreement"
                        ? "Agreement saved · payment or handover needs attention."
                        : state === "review"
                          ? "Check every transfer before approving."
                          : "See what this proposal still needs."}
          </p>
        )}
      </div>
      {ownChange ? (
        <Action
          primary
          disabled={saving}
          onClick={() => {
            setError("");
            setReview(true);
          }}
        >
          Review change
        </Action>
      ) : (
        state !== "waiting-change" && (
          <a
            className={`ui-action${["counter", "review", "shared", "agreement"].includes(state) ? " ui-primary" : ""}`}
            href={href}
          >
            {label}
          </a>
        )
      )}
      {error && !review && <ErrorNotice message={error} />}
      {review && ownChange && (
        <TradeDialog
          title="Replace your offer terms?"
          pending={saving}
          onClose={() => setReview(false)}
        >
          <p>
            The original offer will be replaced. Both participants must review
            the resulting Fit.
          </p>
          <dl className="trade-change-terms">
            <div>
              <dt>Current offer</dt>
              <dd>
                <LotAmount lot={ownChange.before} />
              </dd>
            </div>
            <div>
              <dt>New offer</dt>
              <dd>
                <LotAmount lot={ownChange.after} />
              </dd>
            </div>
            <div>
              <dt>You receive</dt>
              <dd>
                <LotAmount lot={ownChange.receive} />
              </dd>
            </div>
          </dl>
          {error && <ErrorNotice message={error} />}
          <div className="trade-dialog-actions">
            <Action disabled={saving} onClick={() => setReview(false)}>
              Keep current terms
            </Action>
            <Action primary disabled={saving} onClick={() => void adjust()}>
              {saving ? "Updating…" : "Update my offer"}
            </Action>
          </div>
        </TradeDialog>
      )}
    </li>
  );
}
export function TradeHandoff({
  inbox,
  compact = false,
}: {
  inbox: TradeInbox;
  compact?: boolean;
}) {
  if (!inbox.items.length) return null;
  const items = compact ? inbox.items.slice(0, 1) : inbox.items;
  return (
    <section
      className={`trade-handoff${compact ? " is-compact" : ""}`}
      aria-label="Trade updates"
    >
      <h2 className="sr-only">Trade updates</h2>
      <ul>
        {items.map((item) => (
          <Update key={item.key + item.state} item={item} />
        ))}
      </ul>
      {compact && inbox.total > 1 && (
        <a className="ui-action handoff-more" href="#me?tab=fits">
          View all activity <span className="trade-count">{inbox.total}</span>
        </a>
      )}
      {!compact && (inbox.total > inbox.limit || inbox.offset > 0) && (
        <Pagination
          {...inbox}
          change={(offset) => updateQuery({ updatesOffset: offset })}
        />
      )}
    </section>
  );
}
