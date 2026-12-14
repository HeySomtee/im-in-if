import { WalletDialog } from "./WalletDialog";
import { notify } from "./Feedback";
import { channelUsesAsset, walletCapacity } from "./wallet-capacity";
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
import { AppShell, api, establishSession, safeReturnHash } from "./navigation";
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
  const [panel, setPanel] = useState<"channels" | "fund" | "address" | "recovery" | null>(null);
  const [direction, setDirection] = useState<"send" | "receive">("send");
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
          .catch(() => { if (alive) setLoadingChannels(true); });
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
      if (mounted.current) {
        const message = e instanceof Error ? e.message : String(e);
        setError(message);
        notify(message, "error");
      }
    } finally {
      locked.current = false;
      if (mounted.current) setBusy("");
    }
  }
  const asset = network?.assets.find((a) => a.resource === assetId);
  const amountField = useRef<HTMLInputElement>(null);
  const pendingChannel = channels.find(channel => channel.channel_id === pendingRef && channel.state.state_name !== "Closed" && channel.state.state_name !== "ChannelReady");
  const canClearRequest = isUnsignedCkbRequest(pendingChannel);
  function announce(message: string) {
    setNotice(message);
    notify(message, "success");
  }
  function setupChannel(selected: FiberAsset, needed: "send" | "receive") {
    setAssetId(selected.resource);
    setDirection(needed);
    setReview(false);
    setPanel(needed === "receive" || pendingChannel ? "channels" : "fund");
  }
  function closePanel() {
    setPanel(null);
    setCloseId("");
    setReview(false);
  }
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
  const capacity = asset && !loadingChannels ? walletCapacity(channels, asset) : null;
  return (
    <AppShell><main className="compact-preview payment-wallet wallet-overview">
      <header className="wallet-page-heading">
        <div><h1>In-app wallet</h1><p>CKB testnet · This browser</p></div>
        <a className="wallet-return" href={"/" + back}>← {fit ? "Back to my Fit" : "My trades"}</a>
      </header>
      {error && <p className="personal-error" role="alert">{error}</p>}
      {notice && <p className="wallet-feedback" role="status">{notice}</p>}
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
        <PersonalCheckout agreementId={fit} inWallet wallet={checkout}
          channels={loadingChannels ? undefined : channels} onSetupChannel={setupChannel}/>
      )}
      {network && wallet && <>
        <section className="wallet-ledger" aria-labelledby="wallet-balance">
          <div className="wallet-ledger-head"><h2 id="wallet-balance">Wallet balance</h2>
            <span className="wallet-peer-status" data-online={online}>{online ? "Peer connected" : "Peer offline"}</span></div>
          <div className="wallet-account-value"><span>Available on-chain</span>
            <strong>{balance === undefined ? "Checking…" : balance === null ? "Unavailable" : balance + " CKB"}</strong>
            <a className="ui-action ui-primary" href="/fund-wallet" target="_blank" rel="noreferrer">Add funds</a></div>
          <div className="wallet-ledger-tools">
            <Action onClick={() => setPanel("address")}>Receive on-chain</Action>
            <a className="ui-action" href="/fund-wallet?mode=withdraw" target="_blank" rel="noreferrer">Withdraw funds</a>
            <Action onClick={() => setPanel("recovery")}>Wallet recovery</Action>
          </div>
        </section>
        <section className="wallet-rail" aria-labelledby="wallet-rail">
          <div className="wallet-ledger-head"><h2 id="wallet-rail">Fiber channels</h2>
            {network.assets.length > 1 && <label className="wallet-asset-choice"><span className="sr-only">Channel balance asset</span>
              <select value={assetId} onChange={e => setAssetId(e.target.value)}>{network.assets.map(a => <option key={a.resource} value={a.resource}>{a.label}</option>)}</select></label>}</div>
          <div className="wallet-capacity-pair">
            <div><span>Can send</span><strong>{capacity && asset ? assetAmount(capacity.outgoing.toString(), asset) : "Checking…"}</strong></div>
            <div><span>Can receive</span><strong>{capacity && asset ? assetAmount(capacity.incoming.toString(), asset) : "Checking…"}</strong></div>
          </div>
          <p>{!network.peer ? "The pilot operator needs to configure a testnet peer before you can open a channel. You can return here after setup." : pendingChannel && canClearRequest ? "Your channel is awaiting peer acceptance. Review the request if it stays here." : capacity && !capacity.ready ? "Open a channel to use your on-chain funds for Fiber payments." : "Your balance funds outgoing payments. The peer’s balance funds incoming payments."}</p>
          <div className="wallet-ledger-tools">
            {!online && network.peer && <Action disabled={!!busy} primary onClick={() => void run("connect", async () => {
              await wallet.connect(network.peer!); setOnline(true); announce("Connected to the testnet peer.");
            })}>Connect testnet peer</Action>}
            <Action primary={online} disabled={!network.peer || !!busy} onClick={() => { setDirection("send"); setPanel(pendingChannel || capacity?.ready ? "channels" : "fund"); }}>
              {pendingChannel ? "Review channel request" : capacity?.ready ? "Manage channels" : "Open a payment channel"}</Action>
            {!!channels.length && !pendingChannel && !capacity?.ready && <Action onClick={() => { setDirection("send"); setPanel("channels"); }}>Channel history</Action>}
            {(!!pendingChannel || !!capacity?.ready) && <Action disabled={!network.peer || !!busy} onClick={() => { setDirection("send"); setPanel("fund"); }}>Open another channel</Action>}
          </div>
        </section>
        <div className="wallet-session-actions"><Action disabled={!!busy} onClick={() => void run("lock", lock)}>{device ? "Close wallet" : "Lock wallet"}</Action></div>
        {panel && <WalletDialog pending={busy === "channel" && review} title={panel === "fund" ? review ? "Review channel funding" : "Open a payment channel" : panel === "address" ? "Receive on-chain" : panel === "recovery" ? "Wallet recovery" : "Channel details"} onClose={closePanel}>
          {error && <p className="personal-error" role="alert">{error}</p>}
          {panel === "fund" && <>
            <p>{asset && !asset.typeScript ? "For this pilot, commit 500 test CKB and leave extra on-chain for the network fee." : "Fund this wallet with the selected token and enough test CKB for fees and reserves."}</p>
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
                    const result = await wallet.openChannel(
                      network.peer,
                      asset,
                      n,
                      destination,
                    );
                    setReview(false);
                    setPendingRef(result.temporary_channel_id);
                    setPanel("channels");
                    announce(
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
                    {busy === "channel" && review ? "Requesting channel…" : review
                      ? "Commit " + quantity + " " + asset?.symbol
                      : "Review channel funding"}
                  </Action>
                  {review && (
                    <Action disabled={!!busy} onClick={() => setReview(false)}>Edit</Action>
                  )}
                </div>
              </form>
          </>}
          {panel === "address" && <><p>Send testnet funds to your wallet’s CKB address.</p><code>{wallet.address}</code>
            <div className="wallet-ledger-tools"><Action primary onClick={() => void run("copy", async () => { await navigator.clipboard.writeText(wallet.address); announce("Your receiving address was copied."); })}>Copy my address</Action>
            <a className="ui-action" href="https://faucet.nervos.org/" target="_blank" rel="noreferrer">Get test CKB</a></div></>}
          {panel === "recovery" && <><p>Save an encrypted backup of your on-chain deposit key. Keep this browser profile while your Fiber channels are open.</p>
            <div className="wallet-ledger-tools"><a className="ui-action ui-primary" href="/fund-wallet?mode=backup" target="_blank" rel="noreferrer">Back up deposit key</a>
            <a className="ui-action" href="/fund-wallet?mode=recover">Recover on-chain funds</a></div></>}
          {panel === "channels" && <>
            {direction === "receive" && <div className="checkout-capacity-note"><p>The peer needs funds on its side of a channel in this asset. Share your node ID and the amount you need to receive with the pilot operator.</p>
              {network.peer && !pendingChannel && !capacity?.ready && <Action onClick={() => { setReview(false); setPanel("fund"); }}>Open a payment channel</Action>}
            </div>}
            {pendingRef && (loadingChannels || pendingChannel) && (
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
                        announce("Request cleared. Review a new channel amount when ready.");
                        setPanel("fund");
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
                        announce("Channel request and node ID copied.");
                      })
                    }
                  >
                    Copy channel request
                  </Action>
                </div>
              </details>
            )}

            <details><summary>My Fiber node ID</summary><code>{wallet.nodeId}</code>
              <Action onClick={() => void run("copy-node", async () => { await navigator.clipboard.writeText(wallet.nodeId); announce("Node ID copied."); })}>Copy node ID</Action></details>
            {channels.length === 0 ? (
              <p>Add funds, then open a channel to start paying on Fiber.</p>
            ) : (
              channels.map((c) => {
                const token = network.assets.find(a => channelUsesAsset(c, a));
                return (
                  <details key={c.channel_id}>
                    <summary>
                      {token?.label ?? "Token"} channel ·{" "}
                      {c.state.state_name
                        .replace(/([a-z])([A-Z])/g, "$1 $2")
                        .replaceAll("_", " ")
                        .toLowerCase()}
                    </summary>
                    {c.state.state_name === "ChannelReady" && c.enabled && token
                      ? <p>{assetAmount(walletCapacity([c], token).outgoing.toString(), token)} available to send · {assetAmount(walletCapacity([c], token).incoming.toString(), token)} available to receive.</p>
                      : <p>{c.state.state_name === "Closed" ? "Closed channel. Its reference is saved in your wallet history." : "Payment capacity becomes available when the channel is ready and enabled."}</p>}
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
                            announce(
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

          </>}
        </WalletDialog>}
      </>}
    </main></AppShell>
  );
}
