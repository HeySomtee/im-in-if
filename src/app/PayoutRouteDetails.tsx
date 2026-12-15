import { useEffect, useId, useRef, useState } from "react";
import type { PayoutRouteCheck } from "../payments/personal";
import { Action } from "../design/system";
import { api } from "./navigation";

export function PayoutRouteDetails({ agreement, leg, hash, amount, disclosed }: {
  agreement: string; leg: string; hash: string; amount: string; disclosed: boolean;
}) {
  const [report, setReport] = useState<PayoutRouteCheck>();
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const request = useRef<AbortController | null>(null);
  const resultId = useId();
  useEffect(() => () => request.current?.abort(), []);

  async function check() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setChecking(true);
    setError("");
    setReport(undefined);
    try {
      const result = await api<PayoutRouteCheck>("checkout/payout-route", { agreement, leg, hash }, controller.signal);
      if (result.hash !== hash) throw Error("The invoice changed. Check its current payment record.");
      if (!controller.signal.aborted) setReport(result);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "The route check is unavailable.");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setChecking(false);
    }
  }

  const expired = !!report && (report.peerStatus === "expired" || Date.parse(report.expiresAt) <= Date.now());
  const status = report && {
    ready: "The app’s peer is connected. Its channel to the receiving wallet has enough balance for " + amount + " at zero fee. The buyer still needs a route to the peer.",
    disconnected: "The receiving wallet has a channel with the app’s peer, but they are disconnected. Reopen the wallet that issued the invoice, then check again.",
    "no-channel": "The app’s peer has no ready channel to the receiving wallet for this currency. An independent wallet may receive through another peer.",
    insufficient: "The receiving channel cannot carry " + amount + " at zero fee. Check its incoming capacity and forwarding terms.",
    unavailable: "The app’s peer could not verify the receiving channel. You can check again.",
    expired: "",
  }[report.peerStatus];
  return <div className="payout-route-check">
    <Action disabled={checking} aria-controls={resultId} onClick={() => void check()}>Check payout route</Action>
    <div id={resultId} role="status" className="payout-route-result">
      {checking && <p>Checking the invoice and receiving channel…</p>}
      {error && <p>{error}</p>}
      {report && <>
        <strong>{expired ? "Invoice expired" : "Invoice expires"}{" "}
          <time dateTime={report.expiresAt}>{new Date(report.expiresAt).toLocaleString(undefined, {
            month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
          })}</time>
        </strong>
        {expired ? <p>{disclosed
          ? "Check the original receipt. If the buyer confirms failure and the seller verifies it was unpaid, both can choose Recover an expired payment below."
          : "The recipient can create a fresh invoice in this trade."}</p> : <>
          <p>{status}</p>
          {report.acceptsHints === false && <p>This invoice needs a route already known to the buyer’s wallet. {disclosed
            ? "If that route failed, check the original receipt. Once this invoice expires unpaid, both participants can use Recover an expired payment in this trade."
            : "Before sharing it, the recipient can choose Change receiving wallet and create a fresh invoice in the updated in-app wallet."}</p>}
          {report.acceptsHints === true && <p>This invoice supports routing through the app’s peer.</p>}
        </>}
      </>}
    </div>
  </div>;
}
