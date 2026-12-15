import { createHash } from "node:crypto";
import type { FiberAsset } from "./assets.ts";
import {
  invoiceExpiry,
  liveFiber,
  normalizePubkey,
  rpc,
  verifyInvoice,
  type Wallet,
  type Invoice,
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
  capture(hash: string, preimage: string): Promise<void>;
  release(hash: string): Promise<void>;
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
export function hostedOrderRail(peer: Wallet): OrderRail {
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
            description: reference,
            expiry: "0x1c20",
            ...(asset.typeScript ? { udt_type_script: asset.typeScript } : {}),
          },
        ]));
      const bound = inspect(result.invoice, normalizePubkey(peer.pubkey), amount, asset, reference, true);
      if (bound.hash !== hash) throw new Conflict("The escrow peer returned a different payment reference.");
      return { ...bound, invoice: result.invoice_address };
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
      await liveFiber.cancelHold!(peer, hash);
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
      ]);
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
