import type { Fiber, HexString, Script, SendPaymentWithRouterParams } from "@nervosnetwork/fiber-js";
import type { FiberAsset } from "../payments/assets.ts";
import { walletCapacity } from "./wallet-capacity.ts";

type RouteNode = Pick<Fiber, "listChannels" | "buildRouter" | "sendPaymentWithRouter">;
const pubkey = (value: string) => value.toLowerCase().replace(/^0x/, "");

/** Recover the original signed invoice through the pilot peer under the approved zero-fee limit. */
export async function prepareInvoiceRouter(node: RouteNode, payment: {
  invoice: string; hash: HexString; amount: number; asset: FiberAsset; script?: Script;
}, edge: { peer: string; recipient: string; channel: HexString; finalExpiryDelta: HexString }): Promise<SendPaymentWithRouterParams> {
  const amount = BigInt(payment.amount);
  const { channels } = await node.listChannels({ pubkey: edge.peer });
  const candidates = channels.filter(channel => pubkey(channel.pubkey) === pubkey(edge.peer) &&
    /^0x[0-9a-f]{72}$/i.test(channel.channel_outpoint) &&
    walletCapacity([channel], payment.asset).largestOutgoing >= amount);
  if (!candidates.length) throw Error("Your wallet has no ready channel to the payment peer that can send this amount in this currency.");

  for (const channel of candidates) {
    const built = await node.buildRouter({
      amount: `0x${amount.toString(16)}`, udt_type_script: payment.script,
      final_tlc_expiry_delta: edge.finalExpiryDelta,
      hops_info: [
        { pubkey: edge.peer, channel_outpoint: channel.channel_outpoint },
        { pubkey: edge.recipient, channel_outpoint: edge.channel },
      ],
    }).catch(error => {
      if (/no.?path|no.?route|pathfind|not found/i.test(String(error))) return null;
      throw error;
    });
    if (!built) continue;
    const [first, last] = built.router_hops;
    if (built.router_hops.length !== 2 || pubkey(first.target) !== pubkey(edge.peer) ||
      pubkey(last.target) !== pubkey(edge.recipient) ||
      first.channel_outpoint.toLowerCase() !== channel.channel_outpoint.toLowerCase() ||
      last.channel_outpoint.toLowerCase() !== edge.channel.toLowerCase() ||
      BigInt(first.amount_received) !== amount || BigInt(last.amount_received) !== amount) continue;

    const params = { invoice: payment.invoice, payment_hash: payment.hash, router: built.router_hops, udt_type_script: payment.script };
    const estimate = await node.sendPaymentWithRouter({ ...params, dry_run: true });
    if (estimate.status === "Failed" || estimate.payment_hash !== payment.hash || BigInt(estimate.fee) !== 0n)
      throw Error("Fiber could not verify this exact payout at zero routing fee. Your wallet did not send it.");
    return params;
  }
  throw Error("This invoice needs a route your wallet can see. Fiber couldn’t verify one. Check the original payment receipt. If it failed and this invoice expires unpaid, both people can choose Recover an expired payment to request a fresh invoice.");
}
