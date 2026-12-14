import { ExchangeIdentity } from "./ExchangeIdentity";
import { useEffect, useMemo, useRef, useState } from "react";
import { Action } from "../design/system";
import type { FiberAsset } from "../payments/assets";
import { PersonalCheckout } from "./PersonalCheckout";
import {
  openWallet,
  units,
  type BrowserWallet,
  type Peer,
} from "./browser-fiber";
import { preparePaymentWallet } from "./payment-wallet-setup";
import { walletMode, walletRecord } from "./wallet-vault";
import { api, establishSession, safeReturnHash } from "./navigation";
import { assetAmount } from "./asset-display";
import { watchTrades } from "./live";
import type { Channel } from "@nervosnetwork/fiber-js";
import { isUnsignedCkbRequest } from "./channel-request";

type Network = { actor: string; assets: FiberAsset[]; peer: Peer | null };
export default function PersonalWallet() {
  const params = new URLSearchParams(location.search),
    fit = params.get("fit"),
    back = safeReturnHash(params.get("back")) || "#me";
  const [balance, setBalance] = useState<string | null | undefined>(undefined),
    [pendingRef, setPendingRef] = useState("");
  const [network, setNetwork] = useState<Network | null>(null),
    [device, setDevice] = useState(false),
    [pass, setPass] = useState("");
  const [wallet, setWallet] = useState<BrowserWallet | null>(null),
    [channels, setChannels] = useState<Channel[]>([]),
    [loadingChannels, setLoadingChannels] = useState(true);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState("");
  const [assetId, setAssetId] = useState(""),
    [quantity, setQuantity] = useState(""),
    [destination, setDestination] = useState(""),
    [review, setReview] = useState(false);
  const [closeId, setCloseId] = useState(""),
    [online, setOnline] = useState(false);
  const checkout = useMemo(
    () => (wallet && fit ? wallet.checkout(fit) : undefined),
    [wallet, fit],
  );
  const current = useRef<BrowserWallet | null>(null),
    mounted = useRef(false),
    locked = useRef(false);
  useEffect(() => {
    mounted.current = true;
    let alive = true;
    void establishSession()
      .then(() => api<Network>("checkout/network"))
      .then(async (value) => {
        await preparePaymentWallet(value.actor);
        const mode = await walletMode(value.actor);
        const previous = await walletRecord<string>(
          "latest-channel/" + value.actor,
        );
        if (alive) {
          setPendingRef(previous ?? "");
          setNetwork(value);
          setDevice(mode === "device");
          setAssetId(value.assets[0]?.resource ?? "");
        }
      })
      .catch((e) => {
        if (alive) setError(e.message);
      });
    let stopLive: (() => void) | undefined;
    void establishSession()
      .then(() => {
        if (alive) stopLive = watchTrades();
      })
      .catch(() => {});
    return () => {
      alive = false;
      mounted.current = false;
      stopLive?.();
      if (current.current) void current.current.stop();
    };
  }, []);
  useEffect(() => {
    if (!wallet) return;
    let alive = true;
    const refresh = () => {
      if (!document.hidden)
        void wallet
          .balances()
          .then((r) => {
            if (alive) {
              setChannels(r.channels);
              setLoadingChannels(false);
            }
          })
          .catch(() => {});
    };
    let reading = false;
    const readBalance = async () => {
      if (reading || document.hidden) return;
      reading = true;
      try {
        const amount = await wallet.onchainBalance();
        if (alive) setBalance(amount);
      } catch {
        if (alive) setBalance(null);
      } finally {
        reading = false;
      }
    };
    void readBalance();
    refresh();
    const timer = setInterval(refresh, 7000),
      amountTimer = setInterval(() => void readBalance(), 30000);
    return () => {
      alive = false;
      clearInterval(timer);
      clearInterval(amountTimer);
    };
  }, [wallet]);
  async function run(label: string, fn: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(label);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      locked.current = false;
      if (mounted.current) setBusy("");
    }
  }
  const asset = network?.assets.find((a) => a.resource === assetId);
  const amountField = useRef<HTMLInputElement>(null);
  const pendingChannel = channels.find((channel) => channel.channel_id === pendingRef);
  const canClearRequest = isUnsignedCkbRequest(pendingChannel);
  async function unlock() {
    if (!network) return;
    const next = await openWallet(network.actor, pass, false, network.assets);
    if (!mounted.current) {
      await next.stop();
      return;
    }
    current.current = next;
    setDestination(next.address);
    setReview(false);
    setWallet(next);
    setPass("");
    if (network.peer) {
      try {
        await next.connect(network.peer);
        setOnline(true);
      } catch {
        setNotice(
          "Wallet unlocked. Connect the testnet peer to use a channel.",
        );
      }
    }
  }

  const automaticallyOpened = useRef(false);
  useEffect(() => {
    if (network && device && !automaticallyOpened.current) {
      automaticallyOpened.current = true;
      void run("wallet", unlock);
    }
  }, [network, device]);
  async function lock() {
    await wallet?.stop();
    current.current = null;
    setWallet(null);
    setChannels([]);
    setLoadingChannels(true);
    setBalance(undefined);
    setOnline(false);
  }
  return (
    <main className="compact-preview payment-wallet">
      <nav className="wallet-topbar">
        <a href="/#me" aria-label="I’m In If home">
          <ExchangeIdentity />
        </a>
        <a className="app-back" href={"/" + back}>
          {fit ? "Back to my Fit" : "Back to my trades"}
        </a>
      </nav>
      <header>
        <h1>In-app wallet</h1>
        <p>Your testnet wallet, saved in this browser.</p>
      </header>
      {error && (
        <p className="personal-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!network && !error && <p role="status">Checking participant access…</p>}
      {!network && error && (
        <a className="ui-action" href="/#account">
          Open account access
        </a>
      )}
      {network && !wallet && (
        <section>
          <h2>{device ? "Your wallet is ready" : "Unlock this wallet"}</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run("wallet", unlock);
            }}
          >
            {!device && (
              <label>
                Wallet passphrase
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                />
              </label>
            )}
            <Action primary type="submit" disabled={!!busy}>
              {busy
                ? "Opening wallet…"
                : device
                  ? "Open wallet"
                  : "Unlock wallet"}
            </Action>
          </form>
          <a href="/fund-wallet?mode=recover">Recover on-chain funds</a>
        </section>
      )}
      {fit && network && wallet && (
        <PersonalCheckout agreementId={fit} inWallet wallet={checkout} />
      )}
      {network && wallet && (
        <>
          <section>
            <h2>Balance</h2>
            <p>
              {balance === undefined
                ? "Checking available on-chain CKB…"
                : balance === null
                  ? "On-chain balance unavailable. You can still check the address in your wallet."
                  : balance + " CKB available on-chain"}
            </p>
            <p>
              {online
                ? "Connected to the I’m In If testnet peer."
                : network.peer
                  ? "Connect to the testnet peer to open a channel."
                  : "A testnet payment peer has not been configured on this deployment."}
            </p>
            {!online && network.peer && (
              <Action
                disabled={!!busy}
                onClick={() =>
                  void run("connect", async () => {
                    await wallet.connect(network.peer!);
                    setOnline(true);
                  })
                }
              >
                Connect testnet peer
              </Action>
            )}
            <div className="wallet-funding-start">
              <p>Add test tokens from UTXO Global, JoyID or the faucet.</p>
              <code>{wallet.address}</code>
              <div className="wallet-row">
                <a
                  href="/fund-wallet"
                  target="_blank"
                  rel="noreferrer"
                  className="ui-action"
                >
                  Add funds
                </a>
                <Action
                  onClick={() =>
                    void run("copy", async () => {
                      await navigator.clipboard.writeText(wallet.address);
                      setNotice("Your receiving address was copied.");
                    })
                  }
                >
                  Copy my address
                </Action>
                <a
                  href="https://faucet.nervos.org/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Get test CKB
                </a>
              </div>
            </div>
            <p className="wallet-storage-note">
              Keep this browser profile while channels are open. A deposit-key
              backup recovers on-chain funds only.
            </p>
            <div className="wallet-row">
              <a
                className="ui-action"
                href="/fund-wallet?mode=withdraw"
                target="_blank"
                rel="noreferrer"
              >
                Withdraw on-chain funds
              </a>
              <a
                href="/fund-wallet?mode=backup"
                target="_blank"
                rel="noreferrer"
              >
                Back up deposit key
              </a>
            </div>
            <details>
              <summary>Open a payment channel</summary>
              <p>
                Choose how much of your own balance to commit. CKB on-chain fees
                and cell reserves also apply. A peer must accept and supply any
                receiving liquidity.
              </p>
              {asset && !asset.typeScript && (
                <p>For the CKB testnet pilot, commit 500 CKB and leave extra on-chain for the network fee.</p>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run("channel", async () => {
                    if (!network.peer || !asset)
                      throw Error("The channel peer is unavailable.");
                    const n = units(quantity, asset.decimals);
                    if (!review) {
                      setReview(true);
                      return;
                    }
                    setReview(false);
                    const result = await wallet.openChannel(
                      network.peer,
                      asset,
                      n,
                      destination,
                    );
                    setPendingRef(result.temporary_channel_id);
                    setNotice(
                      "Channel requested. Keep this wallet open until funding confirms.",
                    );
                    const updated = await wallet.balances().catch(() => null);
                    if (updated) setChannels(updated.channels);
                  });
                }}
              >
                <label>
                  Channel asset
                  <select
                    value={assetId}
                    disabled={review}
                    onChange={(e) => setAssetId(e.target.value)}
                  >
                    {network.assets.map((v) => (
                      <option key={v.resource} value={v.resource}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Amount to commit
                  <input
                    required
                    inputMode="decimal"
                    ref={amountField}
                    value={quantity}
                    readOnly={review}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </label>
                <label>
                  Your CKB testnet return address
                  <input
                    required
                    pattern="ckt1[a-z0-9]+"
                    value={destination}
                    readOnly={review}
                    spellCheck={false}
                    onChange={(e) => setDestination(e.target.value)}
                  />
                </label>
                {review && (
                  <p>
                    Closing cooperatively returns your remaining channel funds
                    to <code>{destination}</code>.
                  </p>
                )}
                <div className="wallet-row">
                  <Action type="submit" disabled={!!busy || !online}>
                    {review
                      ? "Commit " + quantity + " " + asset?.symbol
                      : "Review channel funding"}
                  </Action>
                  {review && (
                    <Action onClick={() => setReview(false)}>Edit</Action>
                  )}
                </div>
              </form>
            </details>
            {pendingRef && (loadingChannels || (pendingChannel && pendingChannel.state.state_name !== "Closed")) && (
              <details open={canClearRequest || channels.length === 0 || undefined}>
                <summary>Requested channel</summary>
                <p>
                  Keep this wallet open while the peer accepts the request.
                  If it stays in negotiation, check whether you can clear it and try again.
                </p>
                <code>{pendingRef}</code>
                <div className="wallet-row">
                  {canClearRequest && network.peer && (
                    <Action
                      disabled={!!busy || !online}
                      onClick={() => void run("clear-channel", async () => {
                        const result = await wallet.clearChannelRequest(network.peer!, pendingRef);
                        setChannels(result.channels);
                        setPendingRef("");
                        setQuantity("");
                        setReview(false);
                        setNotice("Request cleared. Review a new channel amount when ready.");
                        const details = amountField.current?.closest("details");
                        if (details) details.open = true;
                        amountField.current?.focus();
                      })}
                    >
                      {busy === "clear-channel" ? "Checking with peer…" : "Clear stalled request"}
                    </Action>
                  )}
                  <Action
                    disabled={!!busy}
                    onClick={() =>
                      void run("copy-channel", async () => {
                        await navigator.clipboard.writeText(
                          `Fiber testnet channel ${pendingRef}\nParticipant node ${wallet.nodeId}`,
                        );
                        setNotice("Channel request and node ID copied.");
                      })
                    }
                  >
                    Copy channel request
                  </Action>
                </div>
              </details>
            )}
            <details>
              <summary>My Fiber node ID</summary>
              <code>{wallet.nodeId}</code>
            </details>
            {channels.length === 0 ? (
              <p>Add funds, then open a channel to start paying on Fiber.</p>
            ) : (
              channels.map((c) => {
                const token = network.assets.find((a) =>
                  a.typeScript
                    ? a.typeScript.code_hash ===
                        c.funding_udt_type_script?.code_hash &&
                      a.typeScript.hash_type ===
                        c.funding_udt_type_script.hash_type &&
                      a.typeScript.args === c.funding_udt_type_script.args
                    : !c.funding_udt_type_script,
                );
                return (
                  <details key={c.channel_id}>
                    <summary>
                      {token?.label ?? "Token"} channel ·{" "}
                      {c.state.state_name
                        .replace(/([a-z])([A-Z])/g, "$1 $2")
                        .replaceAll("_", " ")
                        .toLowerCase()}
                    </summary>
                    <p>
                      {token
                        ? assetAmount(BigInt(c.local_balance).toString(), token)
                        : c.local_balance}{" "}
                      on your side for outgoing payments.{" "}
                      {token
                        ? assetAmount(
                            BigInt(c.remote_balance).toString(),
                            token,
                          )
                        : c.remote_balance}{" "}
                      on the peer’s side for incoming payments.
                    </p>
                    <code>{c.channel_id}</code>
                    {c.state.state_name.replaceAll("_", "").toLowerCase() ===
                      "channelready" && (
                      <Action
                        disabled={!!busy}
                        onClick={() =>
                          void run("close", async () => {
                            if (closeId !== c.channel_id) {
                              setCloseId(c.channel_id);
                              return;
                            }
                            await wallet.closeChannel(c.channel_id);
                            setCloseId("");
                            setNotice(
                              "Channel closure requested. Follow the on-chain confirmation.",
                            );
                          })
                        }
                      >
                        {closeId === c.channel_id
                          ? "Confirm closure to return address"
                          : "Close channel to my return address"}
                      </Action>
                    )}
                  </details>
                );
              })
            )}
            <Action disabled={!!busy} onClick={() => void run("lock", lock)}>
              {device ? "Close wallet" : "Lock wallet"}
            </Action>
          </section>
        </>
      )}
    </main>
  );
}
