import { createHash } from "node:crypto";
import type { FiberAsset } from "./assets.ts";
import { matchesAssetScript } from "./channel-state.ts";
import {
  invoiceExpiry,
  invoiceAllowsRouteHints,
  liveFiber,
  normalizePubkey,
  RpcError,
  rpc,
  verifyInvoice,
  type Wallet,
  type Invoice,
  type Channel,
} from "./rpc.ts";
import { paymentHash } from "./observe.ts";
import { Conflict } from "../server/store.ts";

export type BoundOrderInvoice = {
  hash: string;
  invoice: string;
  expires: number;
  node: string;
  reference: string;
};
export type RailHoldState = "open" | "held" | "paid" | "cancelled" | "expired";
export type RailSendState = "unknown" | "pending" | "paid" | "failed";
type Hex = `0x${string}`;
export type DepositHop = { pubkey: string; channel_outpoint: Hex; fee_rate: "0x0"; tlc_expiry_delta: Hex };
export interface OrderRail {
  bind(
    invoice: string,
    node: string,
    amount: string,
    asset: FiberAsset,
    reference: string,
  ): Promise<BoundOrderInvoice>;
  prepare(hash: string, amount: string, asset: FiberAsset, reference: string): Promise<BoundOrderInvoice>;
  holdState(invoice: BoundOrderInvoice, amount: string, asset: FiberAsset): Promise<RailHoldState>;
  depositHop?(invoice: BoundOrderInvoice, payer: string, amount: string, asset: FiberAsset): Promise<DepositHop | null>;
  capture(hash: string, preimage: string): Promise<void>;
  release(hash: string): Promise<void | "confirming">;
  holdsReachable?(hashes: readonly string[]): Promise<boolean>;
  sendState(hash: string): Promise<RailSendState>;
  canSend(invoice: BoundOrderInvoice): Promise<boolean>;
  send(invoice: string): Promise<void>;
}
export function validNode(value: unknown) {
  if (typeof value !== "string" || !/^(?:0x)?(?:02|03)[0-9a-f]{64}$/i.test(value))
    throw new Conflict("Unlock the original Fiber wallet for this order.");
  return normalizePubkey(value);
}
/** The public peer holds each order leg under a different hash. Only zero-fee, exact-asset Fibt work is allowed. */
export function hostedOrderRail(peer: Wallet, forwardingWallets: readonly Wallet[] = []): OrderRail {
  const inspect = (
    invoice: Invoice["invoice"],
    node: string,
    amount: string,
    asset: FiberAsset,
    reference: string,
    allowExpired = false,
  ) => {
    const hash = paymentHash(invoice.data.payment_hash);
    verifyInvoice(
      invoice,
      { hash, amount: Number(amount), recipient: { ...peer, pubkey: node }, asset },
      allowExpired,
    );
    const descriptions = invoice.data.attrs.filter((attr) => Object.hasOwn(attr, "description"));
    if (!invoice.signature || descriptions.length !== 1 || descriptions[0].description !== reference)
      throw new Conflict("The invoice is not signed for this exact order and purpose.");
    return { hash, expires: invoiceExpiry(invoice), node, reference };
  };
  return {
    async bind(encoded, node, amount, asset, reference) {
      await liveFiber.check(peer);
      const { invoice } = await liveFiber.parse(peer, encoded);
      return { ...inspect(invoice, validNode(node), amount, asset, reference), invoice: encoded };
    },
    async prepare(hash, amount, asset, reference) {
      await liveFiber.check(peer);
      const seen = await liveFiber.invoice(peer, hash);
      const result =
        seen ??
        (await rpc<Invoice>(peer, "new_invoice", [
          {
            currency: "Fibt",
            amount: "0x" + BigInt(amount).toString(16),
            payment_hash: hash,
            hash_algorithm: "sha256",
            allow_trampoline_routing: true,
            description: reference,
            expiry: "0x1c20",
            ...(asset.typeScript ? { udt_type_script: asset.typeScript } : {}),
          },
        ]));
      const bound = inspect(result.invoice, normalizePubkey(peer.pubkey), amount, asset, reference, true);
      if (bound.hash !== hash) throw new Conflict("The escrow peer returned a different payment reference.");
      return { ...bound, invoice: result.invoice_address };
    },
    async depositHop(bound, payer, amount, asset) {
      await liveFiber.check(peer);
      const issued = await liveFiber.invoice(peer, bound.hash);
      if (!issued || issued.status !== "Open" || issued.invoice_address !== bound.invoice) return null;
      const checked = inspect(issued.invoice, validNode(peer.pubkey), amount, asset, bound.reference);
      if (checked.hash !== bound.hash || !invoiceAllowsRouteHints(issued.invoice)) return null;
      const recipient = validNode(peer.pubkey), sender = validNode(payer);
      for (const relay of forwardingWallets) {
        const key = validNode(relay.pubkey);
        if (key === recipient || key === sender) continue;
        try {
          await liveFiber.check(relay);
          const [linkedSender, linkedRecipient, all] = await Promise.all([
            liveFiber.isPeerConnected!(relay, sender), liveFiber.isPeerConnected!(relay, recipient),
            rpc<{ channels: (Channel & { received_tlc_balance: string })[] }>(relay, "list_channels", [{}]),
          ]);
          if (!linkedSender || !linkedRecipient) continue;
          const channels = all.channels.filter(c => c.enabled && c.state.state_name === "ChannelReady" &&
            matchesAssetScript(c.funding_udt_type_script, asset.typeScript));
          const inbound = channels.some(c => normalizePubkey(c.pubkey) === sender &&
            BigInt(c.remote_balance) - BigInt(c.received_tlc_balance) >= BigInt(amount));
          const outgoing = channels.find(c => normalizePubkey(c.pubkey) === recipient &&
            c.tlc_fee_proportional_millionths === "0x0" && /^0x[0-9a-f]{72}$/i.test(c.channel_outpoint ?? "") &&
            /^0x[0-9a-f]+$/i.test(c.tlc_expiry_delta ?? "") && BigInt(c.local_balance) - BigInt(c.offered_tlc_balance) >= BigInt(amount));
          if (inbound && outgoing) return { pubkey:key, channel_outpoint:outgoing.channel_outpoint as Hex,
            fee_rate:"0x0", tlc_expiry_delta:outgoing.tlc_expiry_delta as Hex };
        } catch { /* Only a reachable, verified forwarding node can supply its actual channel policy. */ }
      }
      return null;
    },
    async holdState(bound, amount, asset) {
      await liveFiber.check(peer);
      const found = await liveFiber.invoice(peer, bound.hash);
      if (!found) throw new Conflict("The escrow peer has not verified this hold.");
      const checked = inspect(found.invoice, bound.node, amount, asset, bound.reference, true);
      if (checked.hash !== bound.hash || checked.expires !== bound.expires)
        throw new Conflict("The recorded hold does not match the peer.");
      switch (found.status) {
        case "Open":
          return "open";
        case "Received":
          return "held";
        case "Paid":
          return "paid";
        case "Cancelled":
          return "cancelled";
        case "Expired":
          return "expired";
        default:
          throw new Conflict("Fiber has not reported a recognized hold state.");
      }
    },
    async capture(hash, preimage) {
      await liveFiber.check(peer);
      await liveFiber.settleHold!(peer, hash, preimage);
    },
    async release(hash) {
      await liveFiber.check(peer);
      try {
        await liveFiber.cancelHold!(peer, hash);
      } catch (error) {
        // FNN has accepted settlement, but the invoice can remain Received
        // through a forced close. Only get_invoice can prove the final state.
        if (error instanceof RpcError && /payment preimage already exists/i.test(error.message))
          return "confirming" as const;
        throw error;
      }
    },
    async holdsReachable(hashes) {
      await liveFiber.check(peer);
      type Inbound = Channel & { pending_tlcs?: { payment_hash: string }[] };
      const [{ channels }, { peers }] = await Promise.all([
        rpc<{ channels: Inbound[] }>(peer, "list_channels", [{ include_closed: true }]),
        rpc<{ peers: { pubkey: string }[] }>(peer, "list_peers"),
      ]);
      const online = new Set(peers.map(p => normalizePubkey(p.pubkey)));
      // Follow the actual last hop, which can be a relay rather than the payer.
      return hashes.every(hash => channels.some(channel =>
        channel.enabled && channel.state.state_name === "ChannelReady" &&
        online.has(normalizePubkey(channel.pubkey)) &&
        channel.pending_tlcs?.some(t => t.payment_hash === hash)));
    },
    async canSend(bound) {
      await liveFiber.check(peer);
      const plan = await rpc<{ payment_hash: string; fee: string; status: string }>(peer, "send_payment", [
        {
          invoice: bound.invoice,
          max_fee_amount: "0x0",
          max_parts: "0x1",
          timeout: "0x3c",
          dry_run: true,
        },
      ]).catch(error => {
        if (error instanceof RpcError && /no path found|build payment route error|insufficient balance/i.test(error.message))
          return null;
        throw error;
      });
      if (!plan) return false;
      return (
        paymentHash(plan.payment_hash) === bound.hash && plan.status !== "Failed" && BigInt(plan.fee) === 0n
      );
    },
    async sendState(hash) {
      await liveFiber.check(peer);
      const payment = (await liveFiber.payment(peer, hash)) as
        (Awaited<ReturnType<typeof liveFiber.payment>> & { payment_preimage?: string }) | null;
      if (!payment) return "unknown";
      if (paymentHash(payment.payment_hash) !== hash)
        throw new Conflict("The receipt references a different payment.");
      if (payment.status === "Failed") return "failed";
      if (payment.status === "Created" || payment.status === "Inflight") return "pending";
      if (payment.status !== "Success") throw new Conflict("Fiber has not verified the original payment.");
      const proof = payment.payment_preimage;
      if (
        !proof ||
        !/^0x[0-9a-f]{64}$/i.test(proof) ||
        "0x" +
          createHash("sha256")
            .update(Buffer.from(proof.slice(2), "hex"))
            .digest("hex") !==
          hash ||
        BigInt(payment.fee) !== 0n
      )
        throw new Conflict("The completed payment needs its exact Fiber receipt.");
      return "paid";
    },
    async send(invoice) {
      await liveFiber.check(peer);
      await liveFiber.send(peer, invoice, 0);
    },
  };
}
