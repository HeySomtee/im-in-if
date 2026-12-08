import { paymentHash } from "./observe.ts";
export const FIBER_VERSION = "0.11.0-rc1";
export const normalizePubkey = (key: string) =>
  key.toLowerCase().replace(/^0x/, "");
export const TESTNET_CHAIN =
  "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606";
export interface Wallet {
  id: string;
  label: string;
  endpoint: string;
  pubkey: string;
  pairingHash?: string;
}
export interface Invoice {
  invoice_address: string;
  invoice: {
    currency: string;
    amount: string | null;
    data: {
      timestamp: string;
      payment_hash: string;
      attrs: Record<string, unknown>[];
    };
  };
  status?: string;
}
export interface Payment {
  payment_hash: string;
  status: string;
  fee: string;
}
export interface FiberAdapter {
  check(wallet: Wallet): Promise<void>;
  invoice(wallet: Wallet, hash: string): Promise<Invoice | null>;
  create(
    wallet: Wallet,
    preimage: string,
    amount: number,
    description: string,
  ): Promise<Invoice>;
  parse(
    wallet: Wallet,
    invoice: string,
  ): Promise<{ invoice: Invoice["invoice"] }>;
  payment(wallet: Wallet, hash: string): Promise<Payment | null>;
  send(wallet: Wallet, invoice: string, maxFee: number): Promise<Payment>;
}
class RpcError extends Error {
  constructor(message: string) {
    super(message);
  }
}
export async function rpc<T>(
  wallet: Wallet,
  method: string,
  params: unknown[] = [],
): Promise<T> {
  const url = new URL(wallet.endpoint);
  if (
    url.protocol !== "http:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password
  )
    throw Error("Only local testnet RPC is supported.");
  const response = await fetch(url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!response.ok) throw Error("The Fiber node is unavailable.");
  const message = await response.json();
  if (message.error) throw new RpcError(String(message.error.message));
  if (!message.result)
    throw Error("The Fiber node returned an incomplete response.");
  return message.result as T;
}
async function optional<T>(
  wallet: Wallet,
  method: string,
  hash: string,
): Promise<T | null> {
  try {
    return await rpc<T>(wallet, method, [{ payment_hash: paymentHash(hash) }]);
  } catch (error) {
    if (error instanceof RpcError && /not found|not exist/i.test(error.message))
      return null;
    throw error;
  }
}
export const liveFiber: FiberAdapter = {
  async check(wallet) {
    const node = await rpc<{
      pubkey: string;
      chain_hash: string;
      version: string;
    }>(wallet, "node_info");
    if (
      node.chain_hash !== TESTNET_CHAIN ||
      normalizePubkey(node.pubkey) !== normalizePubkey(wallet.pubkey) ||
      node.version !== FIBER_VERSION
    )
      throw Error("Node identity, testnet or pinned version does not match.");
  },
  invoice: (wallet, hash) => optional<Invoice>(wallet, "get_invoice", hash),
  create: (wallet, preimage, amount, description) =>
    rpc<Invoice>(wallet, "new_invoice", [
      {
        amount: "0x" + amount.toString(16),
        currency: "Fibt",
        payment_preimage: preimage,
        hash_algorithm: "sha256",
        expiry: "0xe10",
        description,
      },
    ]),
  parse: (wallet, invoice) => rpc(wallet, "parse_invoice", [{ invoice }]),
  payment: (wallet, hash) => optional<Payment>(wallet, "get_payment", hash),
  send: (wallet, invoice, maxFee) =>
    rpc<Payment>(wallet, "send_payment", [
      {
        invoice,
        max_fee_amount: "0x" + maxFee.toString(16),
        max_parts: "0x1",
        timeout: "0x3c",
      },
    ]),
};
export function verifyInvoice(
  invoice: Invoice["invoice"],
  expected: { hash: string; amount: number; recipient: Wallet },
  allowExpired = false,
) {
  const attr = (key: string) => invoice.data.attrs.find((a) => key in a)?.[key];
  if (
    invoice.currency !== "Fibt" ||
    invoice.amount === null ||
    BigInt(invoice.amount) !== BigInt(expected.amount) ||
    paymentHash(invoice.data.payment_hash) !== expected.hash ||
    attr("udt_script") ||
    attr("udt_type_script") ||
    attr("hash_algorithm") !== "sha256" ||
    normalizePubkey(String(attr("payee_public_key"))) !==
      normalizePubkey(expected.recipient.pubkey)
  )
    throw Error("Invoice does not match the approved testnet CKB payment.");
  const expiry =
    Number(BigInt(invoice.data.timestamp)) +
    Number(BigInt(String(attr("expiry_time") ?? "0x0"))) * 1000;
  if (!allowExpired && (!Number.isFinite(expiry) || expiry <= Date.now()))
    throw Error("The invoice has expired.");
}
