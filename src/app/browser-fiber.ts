import fiberUrl from "@nervosnetwork/fiber-js?url";
import type {
  Fiber,
  Script,
  HexString,
  NewInvoiceParams,
  SendPaymentCommandParams,
} from "@nervosnetwork/fiber-js";
import { parseDocument } from "yaml";
import { configurePeerFunding } from "../../scripts/personal-peer-config";
import { ccc } from "@ckb-ccc/ccc";
import type { FiberAsset } from "../payments/assets";
import type { PersonalCheckoutView, PersonalPayments } from "../payments/personal";
import type { CheckoutWallet, PersonalLeg } from "./PersonalCheckout";
import { api } from "./navigation";
import { coalesceWalletRequests } from "./wallet-requests";
import { prepareInvoiceRouter } from "./invoice-router";
import { isOpeningChannel, isUnsignedCkbRequest } from "./channel-request";
import { saveWalletRecord, walletKeys, walletRecord } from "./wallet-vault";

const chain =
  "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606";
const rpcUrl = "https://testnet.ckbapp.dev/";
export const testnetClient = () => new ccc.ClientPublicTestnet({ url: rpcUrl });
export type Peer = { address: string; pubkey: string };
const hex = (bytes: Uint8Array): HexString =>
  `0x${Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("")}`;
function rpcHex(value: string): HexString {
  if (!/^0x[0-9a-f]+$/i.test(value))
    throw Error("Invalid testnet payment reference.");
  return value as HexString;
}
function assetScript(asset: FiberAsset): Script | undefined {
  const s = asset.typeScript;
  return s
    ? {
        code_hash: rpcHex(s.code_hash),
        hash_type: s.hash_type,
        args: s.args === "0x" ? "0x" : rpcHex(s.args),
      }
    : undefined;
}
const normalized = (value: string) => value.toLowerCase().replace(/^0x/, "");
export function units(text: string, decimals: number): bigint {
  if (!/^\d{1,16}(?:\.\d{1,18})?$/.test(text))
    throw Error("Enter a positive decimal amount.");
  const [whole, fraction = ""] = text.split(".");
  if (fraction.length > decimals)
    throw Error("This amount exceeds the asset’s decimal precision.");
  const n = BigInt(whole + fraction.padEnd(decimals, "0"));
  if (!n || n > BigInt(Number.MAX_SAFE_INTEGER))
    throw Error("Enter an amount within the testnet wallet limit.");
  return n;
}
export async function openWallet(
  actor: string,
  passphrase: string,
  create: boolean,
  assets: readonly FiberAsset[],
) {
  if (!crossOriginIsolated || !navigator.locks)
    throw Error("Open the payment wallet in its own secure browser tab.");
  let unlock!: () => void;
  const holding = new Promise<void>((done) => {
    unlock = done;
  });
  let own!: (yes: boolean) => void;
  const acquired = new Promise<boolean>((done) => {
    own = done;
  });
  void navigator.locks
    .request("if-fiber-" + actor, { ifAvailable: true }, async (lock) => {
      own(!!lock);
      if (lock) await holding;
    })
    .catch(() => own(false));
  if (!(await acquired))
    throw Error(
      "This payment wallet is open in another tab. Return there or lock it first.",
    );
  let node: Fiber | undefined;
  let keys: Uint8Array | undefined;
  try {
    const library = (await import(
      /* @vite-ignore */ fiberUrl
    )) as typeof import("@nervosnetwork/fiber-js");
    keys = await walletKeys(actor, passphrase, create, library.randomSecretKey);
    node = new library.Fiber();
    const config = parseDocument(node.getDefaultConfig("testnet", rpcUrl), {
      schema: "failsafe",
    });
    if (config.errors.length)
      throw Error("The pinned testnet configuration is unavailable.");
    config.setIn(["fiber", "bootnode_addrs"], []);
    config.setIn(["fiber", "announce_listening_addr"], "false");
    configurePeerFunding(config, assets);
    config.setIn(["fiber", "listening_addr"], "/ip4/127.0.0.1/tcp/8228");

    await node.start(
      config.toString({ lineWidth: 0 }),
      keys.slice(0, 32),
      keys.slice(32),
      undefined,
      "error",
      "/if-wallet-" + actor,
    );
    const info = await node.nodeInfo();
    if (info.chain_hash !== chain || info.version !== "0.11.0-rc1")
      throw Error("This wallet could not verify the pinned CKB testnet node.");
    const client = testnetClient(),
      raw = info.default_funding_lock_script;
    const address = ccc.Address.fromScript(
      { codeHash: raw.code_hash, hashType: raw.hash_type, args: raw.args },
      client,
    ).toString();
    await saveWalletRecord("address/" + actor, address);
    const running = node;
    let closed = false;
    async function checkActor() {
      if (closed || (await api<{ actor: string }>("session")).actor !== actor)
        throw Error("Unlock the correct account before continuing.");
    }
    async function connect(peer: Peer) {
      await checkActor();
      const isPeer = (p: { pubkey: string }) =>
        normalized(p.pubkey) === normalized(peer.pubkey);
      if ((await running.listPeers()).peers.some(isPeer)) return;
      await running.connectPeer({
        address: peer.address,
        pubkey: peer.pubkey,
        save: true,
      });
      for (let n = 0; n < 16; n++) {
        if ((await running.listPeers()).peers.some(isPeer)) return;
        await new Promise((done) => setTimeout(done, 500));
      }
      throw Error(
        "The Fiber peer has not connected yet. Check its availability.",
      );
    }
    async function receipt(leg: PersonalLeg) {
      await checkActor();
      if (!leg.hash) throw Error("This leg needs its original invoice first.");
      const result = (await running.getPayment({
        payment_hash: rpcHex(leg.hash),
      })) as Awaited<ReturnType<Fiber["getPayment"]>> & {
        payment_preimage?: HexString | null;
      };
      if (result.payment_hash !== leg.hash)
        throw Error("Fiber returned a different payment reference. Check the original invoice.");

      switch (result.status) {
        case "Created":
          throw Error("Fiber is still preparing this payment. Check the original receipt again shortly.");
        case "Inflight":
          throw Error("This payment is still pending on Fiber. Keep both payment wallets open and check the original receipt.");
        case "Failed": {
          const reason = result.failed_error?.trim().slice(0, 240);
          throw Error(reason ? "Fiber reports that the payment failed. " + reason : "Fiber reports that the payment failed.");
        }
        case "Success":
          if (result.payment_preimage && /^0x[0-9a-f]{64}$/i.test(result.payment_preimage))
            return result.payment_preimage;
          throw Error("Fiber reports that the payment succeeded. The wallet is missing its verification proof. Keep this payment reference.");
        default:
          throw Error("Fiber returned an unknown payment status. Keep this payment reference.");
      }
    }
    async function pay(id: string, leg: PersonalLeg) {
      await checkActor();
      const fresh = await api<PersonalCheckoutView>(
        "checkout?agreement=" + encodeURIComponent(id),
      );
      const actual = fresh.legs.find((l) => l.key === leg.key);
      if (
        !fresh.current ||
        !actual?.payer ||
        !actual.invoice ||
        actual.invoice !== leg.invoice ||
        actual.hash !== leg.hash ||
        actual.amount !== leg.amount ||
        actual.asset.resource !== leg.asset.resource
      )
        throw Error("The payment terms changed. Review the current invoice.");
      const encoded = actual.invoice,
        hash = rpcHex(actual.hash!),
        key = "sent/" + actor + "/" + hash;
      const old = await running
        .getPayment({ payment_hash: hash })
        .catch((e: unknown) => {
          if (/not found|not exist/i.test(String(e))) return null;
          throw e;
        });
      if (old && old.status !== "Failed") {
        if (old.status === "Success" && leg.kind === "payout")
          return { proof: await receipt(leg), message: "Paid." };
        return {
          message:
            "This wallet already submitted the payment. Its original receipt will update.",
        };
      }
      if (!old && (await walletRecord(key)))
        throw Error(
          "An earlier send has an uncertain outcome. Check its original hash in your wallet before trying again.",
        );
      const params: SendPaymentCommandParams = {
        invoice: encoded,
        max_fee_amount: "0x0",
        max_parts: "0x1",
      };
      const previousMissedRoute = old?.status === "Failed" && /no path found/i.test(old.failed_error ?? "");
      let usePeerRoute = leg.kind === "payout" && previousMissedRoute;
      if (!usePeerRoute) {
        try {
          const route = await running.sendPayment({ ...params, dry_run: true });
          if (route.status === "Failed") throw Error(route.failed_error || "Fiber could not build the payment route.");
        }
        catch (error) {
          if (leg.kind !== "payout" || !/no path found/i.test(String(error))) throw error;
          usePeerRoute = true;
        }
      }
      let send = () => running.sendPayment(params);
      if (usePeerRoute) {
        const payment = await api<Awaited<ReturnType<PersonalPayments["releaseInvoice"]>>>(
          "checkout/pay-invoice", { agreement: id, leg: leg.key, hash, routeHint: true },
        );
        if (!payment.routeHint || payment.hash !== hash || payment.invoice !== encoded)
          throw Error("The original payout invoice changed. Review the payment before continuing.");
        const hint = payment.routeHint;
        if (hint.acceptsHints) {
          const hinted = { ...params, hop_hints: [{
            pubkey: hint.pubkey, channel_outpoint: rpcHex(hint.channel_outpoint),
            fee_rate: rpcHex(hint.fee_rate), tlc_expiry_delta: rpcHex(hint.tlc_expiry_delta),
          }] };
          const estimate = await running.sendPayment({ ...hinted, dry_run: true });
          if (estimate.status === "Failed" || estimate.payment_hash !== hash || BigInt(estimate.fee) !== 0n)
            throw Error("Fiber could not verify the same payout through the payment peer at zero routing fee.");
          send = () => running.sendPayment(hinted);
        } else {
          const explicit = await prepareInvoiceRouter(running, {
            invoice: encoded, hash, amount: actual.amount, asset: actual.asset, script: assetScript(actual.asset),
          }, {
            peer: hint.pubkey, recipient: hint.recipient, channel: rpcHex(hint.channel_outpoint),
            finalExpiryDelta: rpcHex(hint.finalExpiryDelta),
          });
          send = () => running.sendPaymentWithRouter(explicit);
        }
      }
      await saveWalletRecord(key, true);
      const result = await send();
      if (result.payment_hash !== hash)
        throw Error(
          "The wallet returned an unexpected payment hash. Check the original invoice.",
        );
      if (result.status === "Failed")
        throw Error(
          "The wallet could not route this payment. Check its available channel balance.",
        );
      if (result.status === "Success" && leg.kind === "payout")
        return { proof: await receipt(leg), message: "Paid." };
      return {
        message:
          leg.kind === "protocol-fee"
            ? "Reservation submitted. The treasury will verify the hold."
            : "Payment submitted. Check the receipt after Fiber confirms.",
      };
    }
    const sendFromWallet = coalesceWalletRequests(
      (id, leg) => JSON.stringify([id, leg.key, leg.hash]),
      pay,
    );
    function checkout(id: string): CheckoutWallet {
      return {
        nodeId: info.pubkey,
        receipt,
        async received(leg) {
          await checkActor();
          return (
            !!leg.hash &&
            (await running.getInvoice({ payment_hash: rpcHex(leg.hash) }))
              .status === "Paid"
          );
        },
        async invoice(leg) {
          await checkActor();
          const random = crypto.getRandomValues(new Uint8Array(32));
          try {
            // Supported by the pinned native RPC; the SDK declaration omits this flag.
            const request: NewInvoiceParams & { allow_trampoline_routing: true } = {
              amount: rpcHex("0x" + leg.amount.toString(16)),
              description: leg.reference,
              currency: "Fibt",
              payment_preimage: hex(random),
              expiry: "0xe10",
              hash_algorithm: "sha256",
              allow_trampoline_routing: true,
              udt_type_script: assetScript(leg.asset),
            };
            const result = await running.newInvoice(request);
            return result.invoice_address;
          } finally {
            random.fill(0);
          }
        },
        pay: (leg) => sendFromWallet(id, leg),
      };
    }
    async function openChannel(
      peer: Peer,
      asset: FiberAsset,
      quantity: bigint,
      returnAddress: string,
    ) {
      await checkActor();
      if (!returnAddress.trim().startsWith("ckt1"))
        throw Error("Enter your own CKB testnet return address.");
      const lock = (await ccc.Address.fromString(returnAddress.trim(), client))
        .script;
      const fundingLock = ccc.Script.from({
        codeHash: raw.code_hash,
        hashType: raw.hash_type,
        args: raw.args,
      });
      const available = await client.getBalance([fundingLock]);
      if (available <= (asset.typeScript ? 0n : quantity))
        throw Error(
          "Fund your personal wallet with enough test CKB for the channel and its on-chain fee.",
        );
      if (asset.typeScript) {
        const type = ccc.Script.from({
          codeHash: asset.typeScript.code_hash,
          hashType: asset.typeScript.hash_type,
          args: asset.typeScript.args,
        });
        let availableTokens = 0n;
        for await (const cell of client.findCells({
          script: fundingLock,
          scriptType: "lock",
          scriptSearchMode: "exact",
          filter: { script: type },
          withData: true,
        })) {
          if (cell.cellOutput.type?.eq(type) && cell.outputData.length >= 34)
            availableTokens += ccc.numLeFromBytes(cell.outputData.slice(0, 34));
          if (availableTokens >= quantity) break;
        }
        if (availableTokens < quantity)
          throw Error(
            "Fund your wallet with the exact testnet token before opening this channel.",
          );
      }
      await connect(peer);
      const original = (await balances()).channels.find(
        (c) =>
          normalized(c.pubkey) === normalized(peer.pubkey) &&
          (asset.typeScript
            ? c.funding_udt_type_script?.code_hash ===
                asset.typeScript.code_hash &&
              c.funding_udt_type_script?.hash_type ===
                asset.typeScript.hash_type &&
              c.funding_udt_type_script?.args === asset.typeScript.args
            : !c.funding_udt_type_script) &&
          isOpeningChannel(c.state.state_name),
      );
      if (original)
        throw Error(
          "This wallet already requested a channel for this asset. Check its existing reference.",
        );
      const script: Script = {
        code_hash: lock.codeHash,
        hash_type: lock.hashType,
        args: lock.args,
      };
      const opened = await running.openChannel({
        pubkey: peer.pubkey,
        funding_amount: rpcHex("0x" + quantity.toString(16)),
        public: true,
        shutdown_script: script,
        tlc_fee_proportional_millionths: "0x0",
        funding_udt_type_script: assetScript(asset),
      });
      await saveWalletRecord(
        "latest-channel/" + actor,
        opened.temporary_channel_id,
      );
      return opened;
    }
    async function clearChannelRequest(peer: Peer, reference: string) {
      await connect(peer);
      const key = "latest-channel/" + actor;
      if ((await walletRecord<string>(key)) !== reference)
        throw Error("Check the latest channel request before continuing.");

      async function findRequest() {
        return (await balances()).channels.find((channel) =>
          channel.channel_id === reference &&
          normalized(channel.pubkey) === normalized(peer.pubkey),
        );
      }
      const request = await findRequest();
      if (!request || !isUnsignedCkbRequest(request))
        throw Error("This request has changed. Review the current channel status.");
      const { clear } = await api<{ clear: boolean }>("checkout/channel-recovery", {
        reference,
        node: info.pubkey,
      });
      if (!clear)
        throw Error("The peer still has a CKB channel for this wallet. Check its status before opening another.");
      if (!isUnsignedCkbRequest(await findRequest()))
        throw Error("This request changed during the check. Review its current status.");
      // The Fiber RPC queues the stop. Verify its effect even if the reply was lost.
      await running.abandonChannel({ channel_id: rpcHex(reference) }).catch(() => {});
      for (let attempt = 0; attempt < 8; attempt++) {
        const channel = await findRequest();
        if (!channel || channel.state.state_name === "Closed") break;
        if (!isUnsignedCkbRequest(channel))
          throw Error("This request has advanced. Review the current channel status.");
        if (attempt === 7)
          throw Error("The request is still negotiating. Keep this wallet open and check with the pilot operator.");
        await new Promise((done) => setTimeout(done, 250));
      }
      await saveWalletRecord(key, "");
      return balances();
    }
    async function closeChannel(id: string) {
      await checkActor();
      return running.shutdownChannel({ channel_id: rpcHex(id), force: false });
    }
    async function balances() {
      await checkActor();
      const pendingFilter: Parameters<Fiber["listChannels"]>[0] & {
        only_pending: boolean;
      } = { only_pending: true };
      const pending = await running.listChannels(pendingFilter);
      const regular = await running.listChannels({});
      const distinct = new Map(
        [...pending.channels, ...regular.channels]
          .filter((c) => c.channel_id)
          .map((c) => [c.channel_id, c]),
      );
      return { channels: [...distinct.values()] };
    }
    async function onchainBalance() {
      const lock = ccc.Script.from({
        codeHash: raw.code_hash,
        hashType: raw.hash_type,
        args: raw.args,
      });
      return ccc.fixedPointToString(await client.getBalance([lock]));
    }
    return {
      address,
      nodeId: info.pubkey,
      checkout,
      connect,
      openChannel: coalesceWalletRequests(
        (peer, asset) =>
          JSON.stringify([normalized(peer.pubkey), asset.resource]),
        openChannel,
      ),
      clearChannelRequest,
      closeChannel,
      balances,
      onchainBalance,
      async stop() {
        if (closed) return;
        closed = true;
        try {
          await running.stop();
        } finally {
          unlock();
        }
      },
    };
  } catch (e) {
    try {
      await node?.stop();
    } catch {}
    unlock();
    throw e;
  } finally {
    keys?.fill(0);
  }
}
export type BrowserWallet = Awaited<ReturnType<typeof openWallet>>;
