import { randomBytes } from "node:crypto";
import { matchesAssetScript, type PeerRequestStatus } from "./channel-state.ts";
import {
  nativeCkb,
  scriptBytes,
  type FiberAsset,
  type TypeScript,
} from "./assets.ts";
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
    signature?: string | null;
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
export function invoiceAllowsRouteHints(invoice: Invoice["invoice"]) {
  // Fiber v0.11 exposes the signed feature vector as a list of flag names.
  return invoice.data.attrs.some(({ feature }) => Array.isArray(feature) &&
    (feature.includes("TRAMPOLINE_ROUTING_OPTIONAL") || feature.includes("TRAMPOLINE_ROUTING_REQUIRED")));
}
export interface FiberAdapter {
  check(wallet: Wallet): Promise<void>;
  invoice(wallet: Wallet, hash: string): Promise<Invoice | null>;
  create(
    wallet: Wallet,
    preimage: string,
    amount: number,
    description: string,
    asset?: FiberAsset,
  ): Promise<Invoice>;
  route?(
    sender: Wallet,
    recipient: Wallet,
    amount: number,
    asset: FiberAsset,
  ): Promise<{ fee: string }>;
  channels?(wallet: Wallet): Promise<Channel[]>;
  isPeerConnected?(wallet: Wallet, pubkey: string): Promise<boolean>;
  parse(
    wallet: Wallet,
    invoice: string,
  ): Promise<{ invoice: Invoice["invoice"] }>;
  hold?(wallet: Wallet, hash: string, amount: number, description: string): Promise<Invoice>;
  settleHold?(wallet: Wallet, hash: string, preimage: string): Promise<unknown>;
  cancelHold?(wallet: Wallet, hash: string): Promise<unknown>;
  payment(wallet: Wallet, hash: string): Promise<Payment | null>;
  send(wallet: Wallet, invoice: string, maxFee: number): Promise<Payment>;
}
export class RpcError extends Error {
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
  if (!message.result && !(["connect_peer", "settle_invoice", "cancel_invoice"].includes(method) && message.result === null))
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
export interface Channel {
  channel_id: string;
  pubkey: string;
  funding_udt_type_script: TypeScript | null;
  state: { state_name: string; state_flags?: string };
  local_balance: string;
  remote_balance: string;
  offered_tlc_balance: string;
  channel_outpoint?: string | null;
  tlc_expiry_delta?: string;
  tlc_fee_proportional_millionths?: string;
  enabled: boolean;
}

export async function readPeerRequest(
  wallet: Wallet, pubkey: string, reference: string, script: TypeScript | null,
): Promise<PeerRequestStatus> {
  await liveFiber.check(wallet);
  // Acceptance can replace the temporary ID with a final ID between these reads.
  const pending = await rpc<{ channels: Channel[] }>(wallet, "list_channels", [{ pubkey, only_pending: true }]);
  const active = await rpc<{ channels: Channel[] }>(wallet, "list_channels", [{ pubkey }]);
  if (!await liveFiber.isPeerConnected?.(wallet, pubkey)) return "offline";
  const present = [...pending.channels, ...active.channels].some(channel =>
    normalizePubkey(channel.pubkey) === pubkey && channel.state.state_name !== "Closed" &&
    (channel.channel_id === reference || matchesAssetScript(channel.funding_udt_type_script, script)),
  );
  return present ? "present" : "missing";
}
export const liveFiber: FiberAdapter = {
  async route(sender, recipient, amount, asset) {
    const result = await rpc<Payment>(sender, "send_payment", [
      {
        target_pubkey: recipient.pubkey,
        amount: "0x" + amount.toString(16),
        payment_hash: "0x" + randomBytes(32).toString("hex"),
        hash_algorithm: "sha256",
        udt_type_script: asset.typeScript ?? undefined,
        max_fee_amount: "0x0",
        max_parts: "0x1",
        dry_run: true,
      },
    ]);
    if (!/^0x[0-9a-f]+$/i.test(result.fee) || BigInt(result.fee) !== 0n)
      throw Error("No route within the zero-fee allowance.");
    return { fee: result.fee };
  },
  async channels(wallet) {
    return (await rpc<{ channels: Channel[] }>(wallet, "list_channels", [{}]))
      .channels;
  },
  async isPeerConnected(wallet, pubkey) {
    const { peers } = await rpc<{ peers: { pubkey: string }[] }>(wallet, "list_peers");
    return peers.some(peer => normalizePubkey(peer.pubkey) === normalizePubkey(pubkey));
  },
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
  create: (wallet, preimage, amount, description, asset = nativeCkb) =>
    rpc<Invoice>(wallet, "new_invoice", [
      {
        amount: "0x" + amount.toString(16),
        currency: "Fibt",
        payment_preimage: preimage,
        hash_algorithm: "sha256",
        expiry: "0xe10",
        description,
        ...(asset.typeScript ? { udt_type_script: asset.typeScript } : {}),
      },
    ]),
  hold: (wallet, hash, amount, description) => rpc<Invoice>(wallet, "new_invoice", [{
    amount: "0x" + amount.toString(16), currency: "Fibt", payment_hash: hash,
    hash_algorithm: "sha256", expiry: "0xe10", description,
  }]),
  settleHold: (wallet, hash, preimage) => rpc(wallet, "settle_invoice", [{payment_hash: hash, payment_preimage: preimage}]),
  cancelHold: (wallet, hash) => rpc(wallet, "cancel_invoice", [{payment_hash: hash}]),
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
  expected: {
    hash: string;
    amount: number;
    recipient: Wallet;
    asset?: FiberAsset;
  },
  allowExpired = false,
) {
  const attr = (key: string) => {
    const found = invoice.data.attrs.filter((a) => key in a);
    if (found.length > 1) throw Error("Ambiguous invoice attribute.");
    return found[0]?.[key];
  };
  const expectedScript = expected.asset?.typeScript
    ? scriptBytes(expected.asset.typeScript)
    : null;
  const actualScript = attr("udt_script");
  if (
    invoice.currency !== "Fibt" ||
    invoice.amount === null ||
    BigInt(invoice.amount) !== BigInt(expected.amount) ||
    paymentHash(invoice.data.payment_hash) !== expected.hash ||
    (expectedScript
      ? typeof actualScript !== "string" ||
        actualScript.toLowerCase() !== expectedScript
      : !!actualScript) ||
    !!attr("udt_type_script") ||
    attr("hash_algorithm") !== "sha256" ||
    normalizePubkey(String(attr("payee_public_key"))) !==
      normalizePubkey(expected.recipient.pubkey)
  )
    throw Error(
      "Invoice does not match the approved exact-asset testnet payment.",
    );
  const expiry =
    Number(BigInt(invoice.data.timestamp)) +
    Number(BigInt(String(attr("expiry_time") ?? "0x0"))) * 1000;
  if (!allowExpired && (!Number.isFinite(expiry) || expiry <= Date.now()))
    throw Error("The invoice has expired.");
}

export function invoiceExpiry(invoice: Invoice["invoice"]) {
  const values = invoice.data.attrs.filter((a) =>
    Object.hasOwn(a, "expiry_time"),
  );
  if (values.length !== 1) throw Error("Invoice expiry is ambiguous.");
  const result =
    Number(BigInt(invoice.data.timestamp)) +
    Number(BigInt(String(values[0].expiry_time))) * 1000;
  if (!Number.isSafeInteger(result)) throw Error("Invalid invoice expiry.");
  return result;
}
