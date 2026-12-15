import type { Fiber, HexString, SendPaymentCommandParams } from "@nervosnetwork/fiber-js";
import type { DepositHop } from "../payments/order-rail";

export class OrderDepositRouteUnavailable extends Error {
  constructor() {
    super("No zero-fee route to the order’s payment peer. Check payment capacity, then retry the original invoice.");
    this.name = "OrderDepositRouteUnavailable";
  }
}
const missedRoute = (reason: unknown) => /no.?path|no (?:payment )?route|insufficient (?:balance|liquidity)|insufficient.*(?:outbound|inbound)|amount.*(?:exceeds|larger than).*liquidity/i.test(String(reason));

/** Dry-runs only. The caller separately rechecks the account and records the original hash before sending. */
export async function prepareDepositPayment(
  node: Pick<Fiber, "sendPayment">,
  original: { invoice: string; hash: HexString },
  supportsHints: boolean,
  verifiedHop: () => Promise<DepositHop | null>,
): Promise<SendPaymentCommandParams> {
  const basic = { invoice:original.invoice, max_fee_amount:"0x0", max_parts:"0x1", timeout:"0x3c" } as const;
  async function viable(params: SendPaymentCommandParams) {
    try {
      const result = await node.sendPayment({ ...params, dry_run: true });
      if (result.payment_hash !== original.hash) throw Error("The route check returned a different escrow invoice.");
      if (result.status === "Failed" && missedRoute(result.failed_error)) return false;
      if (result.status === "Failed") throw Error("Fiber could not verify the original escrow invoice.");
      return BigInt(result.fee) === 0n;
    } catch (error) {
      if (missedRoute(error)) return false;
      throw error;
    }
  }
  if (await viable(basic)) return basic;
  if (supportsHints) {
    const hop = await verifiedHop();
    if (hop && hop.fee_rate === "0x0" && /^0[23][0-9a-f]{64}$/i.test(hop.pubkey) &&
      /^0x[0-9a-f]{72}$/i.test(hop.channel_outpoint) && /^0x[0-9a-f]+$/i.test(hop.tlc_expiry_delta)) {
      const hinted = { ...basic, hop_hints: [hop] };
      if (await viable(hinted)) return hinted;
    }
  }
  throw new OrderDepositRouteUnavailable();
}
