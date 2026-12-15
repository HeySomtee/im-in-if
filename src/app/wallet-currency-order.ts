import { ccc } from "@ckb-ccc/ccc";
import type { Fiber, HexString, NewInvoiceParams } from "@nervosnetwork/fiber-js";
import {
  orderInvoiceReference,
  roleAmounts,
  type HeldOrderView,
  type Quantity,
} from "../market/held-order-types";
import type { FiberAsset } from "../payments/assets";
import { api } from "./navigation";
import { assertWalletAsset, ckbScript } from "./wallet-asset-balance";
import { coalesceWalletRequests } from "./wallet-requests";
import { saveWalletRecord, walletRecord } from "./wallet-vault";
import { prepareDepositPayment } from "./order-deposit-route";
import type { DepositHop } from "../payments/order-rail";

type CurrencyWalletNode = Pick<Fiber, "newInvoice" | "parseInvoice" | "getPayment" | "sendPayment">;
type HoldInvoice = Quantity & { hash: HexString; invoice: string; reference: string; node: string; routeHint?: DepositHop | null };
const hex = (n: bigint): HexString => `0x${n.toString(16)}`;
const norm = (key: string) => key.toLowerCase().replace(/^0x/, "");
const amountKey = (q: Quantity) => [q.asset.resource, q.amount].join("/");
/** Both methods operate only on the order shown at initial consent or its persisted, same-wallet authorization. */
export function currencyOrderWallet(
  running: CurrencyWalletNode,
  node: string,
  actor: string,
  assets: readonly FiberAsset[],
  checkActor: () => Promise<void>,
) {
  const call = <T>(action: string, body: unknown) => api<T>("currency-orders/" + action, body);
  const fetchOrder = (id: string) => api<HeldOrderView>("currency-orders/order?id=" + encodeURIComponent(id));
  const entry = (v: HeldOrderView) => "currency-order/" + actor + "/" + v.id + "/" + v.version + "/" + v.role;
  type Consent = { node: string; amount: string; receive: string; minimum: string; policy: string };
  function consent(v: HeldOrderView): Consent {
    const a = roleAmounts(v.terms, v.role);
    return {
      node: norm(node),
      amount: amountKey(a.send),
      receive:
        v.role === "customer" && v.pricing === "market" ? a.receive.asset.resource : amountKey(a.receive),
      minimum: v.minimumReceived,
      policy: v.terms.feePolicy,
    };
  }
  async function invoice(v: HeldOrderView, kind: "refund" | "payout", value: Quantity) {
    assertWalletAsset(value.asset, assets);
    const key = entry(v) + "/" + kind + "/" + amountKey(value);
    const prior = await walletRecord<{ invoice: string; until: number }>(key);
    if (prior && prior.until > Date.now() + 5 * 60_000) return prior.invoice;
    const secret = crypto.getRandomValues(new Uint8Array(32)),
      until = Date.now() + 7 * 24 * 3600_000;
    try {
      const req: NewInvoiceParams & { allow_trampoline_routing: true } = {
        amount: hex(BigInt(value.amount)),
        currency: "Fibt",
        expiry: hex(7n * 24n * 3600n),
        payment_preimage: ccc.hexFrom(secret),
        description: orderInvoiceReference(v.id, v.version, v.role, kind),
        hash_algorithm: "sha256",
        allow_trampoline_routing: true,
        ...(value.asset.typeScript
          ? {
              udt_type_script: {
                code_hash: value.asset.typeScript.code_hash as HexString,
                hash_type: value.asset.typeScript.hash_type,
                args: value.asset.typeScript.args as HexString,
              },
            }
          : {}),
      };
      const received = await running.newInvoice(req);
      await saveWalletRecord(key, { invoice: received.invoice_address, until });
      return received.invoice_address;
    } finally {
      secret.fill(0);
    }
  }
  async function verifyHold(v: HeldOrderView, hold: HoldInvoice) {
    const sums = roleAmounts(v.terms, v.role);
    assertWalletAsset(hold.asset, assets);
    if (
      amountKey(sums.send) !== amountKey(hold) ||
      hold.reference !== orderInvoiceReference(v.id, v.version, v.role, "deposit")
    )
      throw Error("The escrow hold differs from the amount you approved.");
    const { invoice: parsed } = await running.parseInvoice({ invoice: hold.invoice });
    const attrs = parsed.data.attrs as unknown as Record<string, unknown>[];
    const attr = (key: string) => {
      const entries = attrs
        .flatMap((a) => Object.entries(a))
        .filter(([k]) => k.replaceAll("_", "").toLowerCase() === key);
      if (entries.length > 1) throw Error("The escrow invoice has ambiguous terms.");
      return entries[0]?.[1];
    };
    const script = hold.asset.typeScript ? ccc.hexFrom(ckbScript(hold.asset.typeScript).toBytes()) : null;
    if (
      parsed.currency !== "Fibt" ||
      !parsed.signature ||
      BigInt(parsed.amount ?? "0") !== BigInt(hold.amount) ||
      parsed.data.payment_hash !== hold.hash ||
      attr("description") !== hold.reference ||
      norm(String(attr("payeepublickey"))) !== norm(hold.node) ||
      String(attr("hashalgorithm")).toLowerCase() !== "sha256" ||
      (attr("udtscript") ?? null) !== script
    )
      throw Error("The signed escrow invoice does not match this testnet order.");
    const network = await api<{ peer: { pubkey: string } | null }>("checkout/network");
    if (!network.peer || norm(network.peer.pubkey) !== norm(hold.node))
      throw Error("The invoice belongs to a different payment peer.");
    const feature = attr("feature");
    return Array.isArray(feature) && (feature.includes("TRAMPOLINE_ROUTING_OPTIONAL") || feature.includes("TRAMPOLINE_ROUTING_REQUIRED"));
  }
  const run = coalesceWalletRequests<
    [HeldOrderView, (() => Promise<void>) | undefined, boolean],
    HeldOrderView
  >(
    (v) => entry(v),
    async (v, prepare, resume) => {
      await checkActor();
      let current = await fetchOrder(v.id);
      if (v.version !== current.version || v.role !== current.role || !current.configured)
        throw Error("Reopen the current order before continuing.");
      const stored = await walletRecord<Consent>(entry(v)),
        terms = consent(current);
      if (current.walletNode && norm(current.walletNode) !== norm(node))
        throw Error("Open the wallet that approved this order.");
      if ((resume && !stored) || (stored && JSON.stringify(stored) !== JSON.stringify(terms)))
        throw Error("Review this order on the original wallet before continuing.");
      if (!current.approved) {
        if (
          resume ||
          !current.canApprove ||
          JSON.stringify(consent(v)) !== JSON.stringify(terms) ||
          (v.role === "provider" && v.rateVersion !== current.rateVersion)
        )
          throw Error("The exchange terms changed. Review the current amounts.");
        const amounts = roleAmounts(current.terms, current.role);
        const refundInvoice = await invoice(current, "refund", amounts.send);
        const payoutInvoice =
          current.role === "customer" && current.pricing === "market"
            ? undefined
            : await invoice(current, "payout", amounts.receive);
        await saveWalletRecord(entry(v), terms);
        current = await call<HeldOrderView>("approve", {
          id: v.id,
          version: v.version,
          confirm: true,
          node,
          rateVersion: v.rateVersion,
          refundInvoice,
          payoutInvoice,
        });
      } else if (!stored && !resume) {
        if (JSON.stringify(consent(v)) !== JSON.stringify(terms))
          throw Error("Review the approved amounts on this wallet.");
        await saveWalletRecord(entry(v), terms);
      }
      const amounts = roleAmounts(current.terms, current.role);
      if (prepare && ["settling", "refunding"].includes(current.status)) await prepare();
      for (const kind of ["payout", "refund"] as const) {
        if (kind === "payout" ? !current.payoutNeeded : !current.refundNeeded) continue;
        const value = kind === "payout" ? amounts.receive : amounts.send;
        const encoded = await invoice(current, kind, value);
        current = await call<HeldOrderView>("destination", {
          id: v.id,
          version: v.version,
          node,
          kind,
          invoice: encoded,
        });
      }
      const deposit = current.receipts.find((r) => r.kind === "deposit" && r.role === current.role);
      if (
        current.status === "funding" &&
        current.approved &&
        deposit &&
        ["ready", "pending"].includes(deposit.status)
      ) {
        if (prepare) await prepare();
        await checkActor();
        const hold = await call<HoldInvoice>("deposit", { id: v.id, version: v.version });
        if (hold.hash !== deposit.hash) throw Error("Open the original escrow invoice for this order.");
        const supportsHints = await verifyHold(current, hold);
        const seenKey = entry(v) + "/sent/" + hold.hash;
        const previous = await running.getPayment({ payment_hash: hold.hash }).catch((e: unknown) => {
          if (/not found|not exist/i.test(String(e))) return null;
          throw e;
        });
        if (!previous && (await walletRecord(seenKey)))
          throw Error("The original submission has no receipt yet. Check its status before sending again.");
        if (!previous || previous.status === "Failed") {
          const params = await prepareDepositPayment(running, hold, supportsHints, async () => {
            const checked = await call<HoldInvoice>("deposit", { id:v.id, version:v.version, hash:hold.hash, routeHint:true });
            if (checked.hash !== hold.hash || checked.invoice !== hold.invoice) throw Error("The escrow invoice changed during route discovery.");
            return checked.routeHint ?? null;
          });
          await checkActor();
          await saveWalletRecord(seenKey, true);
          const result = await running.sendPayment(params);
          if (result.payment_hash !== hold.hash || result.status === "Failed")
            throw Error("Fiber did not confirm the original hold. Reopen its status before retrying.");
        }
      }
      return call<HeldOrderView>("sync", { id: v.id });
    },
  );
  return {
    currencyOrder: (view: HeldOrderView, prepareCapacity?: () => Promise<void>) =>
      run(view, prepareCapacity, false),
    resumeCurrencyOrder: (view: HeldOrderView, prepareCapacity?: () => Promise<void>) =>
      run(view, prepareCapacity, true),
  };
}
