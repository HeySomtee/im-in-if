import { useCallback, useEffect, useRef, useState } from "react";
import { Action } from "../design/system";
import { humanUnits } from "../market/units";
import type { FiberAsset } from "../payments/assets";
import type { CapacityNeed, CapacityScope } from "../payments/capacity-plan";
import type { BrowserWallet, Peer } from "./browser-fiber";
import type { CapacityRequest } from "../server/capacity-requests";
import "./capacity-setup.css";
type View = Awaited<ReturnType<BrowserWallet["capacity"]["preview"]>>;
function sameScope(row: CapacityRequest, view: View) {
  return (
    row.version === view.version &&
    row.scope.kind === view.scope.kind &&
    row.scope.id === view.scope.id &&
    (row.scope.leg === view.scope.leg || (view.scope.kind === "order" && (!view.scope.leg || !row.scope.leg)))
  );
}
const amount = (n: string, asset: FiberAsset) =>
  humanUnits(n, asset.decimals) + " " + (asset.symbol === "CWBTC" ? "cWBTC" : asset.symbol);
const ckb = (n: string) => humanUnits(n, 8) + " CKB";
const requestStatus: Record<CapacityRequest["state"], string> = {
  approved: "Approved",
  starting: "Negotiating channel terms",
  "peer-review": "Waiting for the pilot operator",
  accepting: "Peer acceptance recorded",
  opening: "Waiting for Fiber confirmation",
  ready: "Ready",
  cancelled: "Closed",
};

export function CapacitySetup({
  wallet,
  peer,
  assets,
  scope,
  wanted,
  monitorOnly = false,
}: {
  wallet: BrowserWallet;
  peer: Peer | null;
  assets: FiberAsset[];
  scope: CapacityScope;
  wanted?: CapacityNeed;
  monitorOnly?: boolean;
}) {
  const [snapshot, setSnapshot] = useState<{ wallet: BrowserWallet; key: string; value: View } | null>(null),
    [error, setError] = useState(""),
    [working, setWorking] = useState(false);
  const [refresh, setRefresh] = useState(0),
    key = JSON.stringify([scope, wanted]);
  const view = snapshot?.key === key && snapshot.wallet === wallet ? snapshot.value : null;
  const alive = useRef(false),
    busy = useRef(false);
  const authorize = useCallback(async () => {
    if (!view || !peer || error) throw Error(error || "Wait for the current channel check.");
    if (view.ready) return;
    if (!view.connected || !view.consistent)
      throw Error("Connect your wallet to the peer and check again.");
    if (view.requests.length)
      throw Error("Channel setup is pending. Return here when the channel is ready.");
    if (view.limits.some((l) => view.inFlight.includes(l.resource)))
      throw Error(
        "This currency already has a channel opening. Review the existing request in your wallet.",
      );
    if (!view.limits.length)
      throw Error(
        "The balance is split across channels. Ask the operator to rebalance one route for the full payment.",
      );
    if (busy.current) throw Error("Channel approval is already in progress.");
    busy.current = true;
    setWorking(true);
    try {
      await wallet.capacity.authorize(view, wanted);
      setRefresh((n) => n + 1);
    } finally {
      busy.current = false;
      if (alive.current) setWorking(false);
    }
  }, [view, peer, wallet, key, error]);
  useEffect(() => {
    alive.current = true;
    let current = true,
      reading = false;
    const read = async () => {
      if (reading || document.hidden) return;
      reading = true;
      try {
        const result = await wallet.capacity.preview(scope, wanted);
        if (!current) return;
        setError("");
        setSnapshot({ key, wallet, value: result });
        if (peer && result.connected)
          for (const request of result.requests.filter((r) => sameScope(r, result))) {
            await wallet.capacity.reconcile(request, peer);
            if (request.state !== "approved" || (!result.ready && result.consistent))
              void wallet.capacity.provision(request, peer).catch((e) => {
                if (current) setError(e.message || "Check the original channel request.");
              });
          }
      } catch (e) {
        if (current) setError((e as Error).message);
      } finally {
        reading = false;
      }
    };
    setSnapshot(null);
    void read();
    const timer = setInterval(read, 5_000);
    document.addEventListener("visibilitychange", read);
    return () => {
      current = false;
      alive.current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, [wallet, peer, key, refresh]);
  const pending = view?.requests.length;
  const existing = view?.limits.some((l) => view.inFlight.includes(l.resource));
  if (monitorOnly && !pending) return null;
  return (
    <section className="capacity-review" aria-label="Channel capacity for this payment">
      <h3>{scope.kind === "order" ? "Direct channel setup" : "Channel capacity"}</h3>
      {scope.kind === "order" && !monitorOnly && !pending && <p>
        {scope.leg === "receive" ? "Your wallet needs more room to receive this amount." :
        "You can retry the existing route or review a direct channel with the payment peer."}
      </p>}
      {error && <p role="alert">{error}</p>}
      {!view && !error && <p role="status">Checking your wallet and the peer…</p>}
      {view && (
        <>
          <dl className="capacity-lines">
            {view.lines.map((l, i) => {
              const asset = assets.find((a) => a.resource === l.resource)!;
              return (
                <div key={l.resource + l.direction + i}>
                  <dt>
                    {l.direction === "send" ? "To send" : "To receive"} {amount(l.amount, asset)}
                  </dt>
                  <dd>
                    {amount(l.available, asset)} available ·{" "}
                    {l.shortfall === "0"
                      ? l.split
                        ? "Split across routes"
                        : "Covered"
                      : amount(l.shortfall, asset) + " needed"}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p role="status">
            {view.ready
              ? "Your channels cover these amounts."
              : !view.connected
                ? "Connect to the payment peer to continue."
                : pending || existing
                  ? "Setup is pending. The pilot operator can review the request. Your usable balance updates when Fiber confirms the channel."
                  : !view.consistent
                    ? "Your wallet and the peer are synchronizing balances."
                    : view.lines.some((l) => l.split)
                      ? "One payment needs one route. The operator must rebalance the split funds."
                      : "Only the missing amounts below will be requested."}
          </p>
          {!view.ready && !pending && !existing && view.limits.length > 0 && (
            <dl className="capacity-lines">
              {view.limits.map((l) => {
                const asset = assets.find((a) => a.resource === l.resource)!;
                return (
                  <div key={l.resource}>
                    <dt>{asset.symbol} channel opening</dt>
                    <dd>
                      Your funds {amount(l.send, asset)} · Peer provides {amount(l.receive, asset)}
                    </dd>
                    <dd>
                      Your CKB reserve up to {ckb(l.reserve)} · Network fee up to {ckb(l.networkFee)}
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
          {!view.ready && !pending && !existing && view.limits.length > 1 && (
            <p className="capacity-total">
              Across {view.limits.length} channels, your CKB reserve is capped at{" "}
              {ckb(String(view.limits.reduce((n, l) => n + BigInt(l.reserve), 0n)))} and total network
              fees at {ckb(String(view.limits.reduce((n, l) => n + BigInt(l.networkFee), 0n)))}.
            </p>
          )}
          {!!pending && (
            <details>
              <summary>Channel request details</summary>
              {view.requests.map((r) => (
                <p key={r.id}>
                  {assets.find((a) => a.resource === r.resource)?.symbol} · {requestStatus[r.state]} ·
                  Request <code>{r.id}</code>
                  {r.state === "approved" && !sameScope(r, view) && (
                    <Action
                      onClick={() =>
                        void wallet.capacity
                          .withdraw(r.id)
                          .then(() => setRefresh((x) => x + 1))
                          .catch((e) => setError(e.message))
                      }
                    >
                      Withdraw unused approval
                    </Action>
                  )}
                </p>
              ))}
            </details>
          )}
          {!monitorOnly && !view.ready && !pending && !existing && view.limits.length > 0 && (
            <Action
              primary
              disabled={working || !view.connected || !view.consistent || !!error}
              onClick={() =>
                void authorize().catch((e) => setError(e.message))
              }
            >
              Approve channel setup
            </Action>
          )}
        </>
      )}
      {error && <Action onClick={() => setRefresh((n) => n + 1)}>Check again</Action>}
    </section>
  );
}
