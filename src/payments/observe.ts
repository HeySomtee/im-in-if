/** Read-only Fiber RPC observation. A hash lookup alone does not link a payment to a Fit. */
export function paymentHash(input: unknown) {
  if (typeof input !== "string" || !/^0x[0-9a-f]{64}$/i.test(input))
    throw Error("Expected a 32-byte payment hash with a 0x prefix.");
  return input.toLowerCase();
}
interface Sender {
  payment_hash: string;
  status: string;
}
interface Receiver {
  invoice: {
    data: { payment_hash: string };
    currency: string;
    amount: string | null;
  };
  status: string;
}
export function observation(hash: string, sender: Sender, receiver: Receiver) {
  if (
    paymentHash(sender.payment_hash) !== paymentHash(hash) ||
    paymentHash(receiver.invoice.data.payment_hash) !== paymentHash(hash)
  )
    throw Error("Node responses reference a different payment.");
  return {
    paymentHash: hash,
    sender: sender.status,
    receiver: receiver.status,
    invoiceCurrency: receiver.invoice.currency,
    invoiceAmount: receiver.invoice.amount,
    bothReportCompletion:
      sender.status === "Success" && receiver.status === "Paid",
  };
}
export async function readNode<T>(
  endpoint: string,
  method: "get_payment" | "get_invoice",
  hash: string,
): Promise<T> {
  const url = new URL(endpoint);
  if (
    url.protocol !== "http:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
  )
    throw Error("Use a local Fiber RPC endpoint.");
  const response = await fetch(url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params: [{ payment_hash: paymentHash(hash) }],
    }),
  });
  if (!response.ok) throw Error("Fiber returned HTTP " + response.status);
  const message = await response.json();
  if (message.error || !message.result)
    throw Error("Node could not return " + method + " for this hash.");
  return message.result as T;
}
export async function observe(hash: string, sender: string, receiver: string) {
  const [s, r] = await Promise.all([
    readNode<Sender>(sender, "get_payment", hash),
    readNode<Receiver>(receiver, "get_invoice", hash),
  ]);
  return observation(hash, s, r);
}
