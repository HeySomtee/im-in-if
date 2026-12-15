import { WalletDialog } from "./WalletDialog";
import { CapacitySetup, type CapacityApproval } from "./CapacitySetup";
import type { CapacityNeed, CapacityScope } from "../payments/capacity-plan";
import type { ComponentType } from "react";
import { notify } from "./Feedback";
import { assetChannels, channelStage, walletCapacity } from "./wallet-capacity";
import { cwbtcTypeScript } from "../../scripts/personal-peer-config";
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
import { walletMode } from "./wallet-vault";
import { AppShell, api, establishSession, safeReturnHash } from "./navigation";
import { humanUnits } from "../market/units";
import { watchTrades } from "./live";
import type { Channel } from "@nervosnetwork/fiber-js";
import { matchesAssetScript, type PeerRequestStatus } from "../payments/channel-state.ts";

type Network = { actor: string; assets: FiberAsset[]; peer: Peer | null };
const symbolOf = (a: FiberAsset) => a.symbol === "CWBTC" ? "cWBTC" : a.symbol;
const displayCapacity = (value: bigint, a: FiberAsset) => humanUnits(String(value), a.decimals) + " " + symbolOf(a);
const channelLabels: Record<ReturnType<typeof channelStage>, string> = {
  "awaiting-peer": "Awaiting peer acceptance", opening: "Opening", ready: "Ready",
  disabled: "Disabled", closing: "Closing", closed: "Closed", unknown: "Checking state",
};
export default function PersonalWallet({OrderWallet}: {OrderWallet?: ComponentType<{
  id:string; wallet:BrowserWallet; prepareCapacity?:()=>Promise<void>;
}>} = {}) {
  const params = new URLSearchParams(location.search),
    fit = params.get("fit"), currencyOrder = params.get("order"),
    back = safeReturnHash(params.get("back")) || "#me";
  const [balances, setBalances] = useState<Record<string, string | null>>({}),
    [balanceRead, setBalanceRead] = useState(0);
  const [submitted, setSubmitted] = useState<{ id: string; resource: string; knownIds: string[] }[]>([]);
  const [network, setNetwork] = useState<Network | null>(null),
    [device, setDevice] = useState(false),
    [pass, setPass] = useState("");
  const [wallet, setWallet] = useState<BrowserWallet | null>(null),
    [channels, setChannels] = useState<Channel[]>([]),
    [loadingChannels, setLoadingChannels] = useState(true),
    [channelError, setChannelError] = useState(false);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState("");
  const [assetId, setAssetId] = useState(""),
    [quantity, setQuantity] = useState(""),
    [destination, setDestination] = useState(""),
    [review, setReview] = useState(false);
  const [panel, setPanel] = useState<"channels" | "fund" | "address" | "recovery" | "capacity" | null>(null);
  const [capacityScope,setCapacityScope]=useState<CapacityScope|null>(null),[capacityTarget,setCapacityTarget]=useState("");
  const [wanted,setWanted]=useState<CapacityNeed|undefined>(), [orderApproval,setOrderApproval]=useState<CapacityApproval|null>(null);
  const [direction, setDirection] = useState<"send" | "receive">("send");
  const [closeId, setCloseId] = useState(""),
    [online, setOnline] = useState<boolean | null>(null);
  const [checkedRequest, setCheckedRequest] = useState<{ id: string; status: PeerRequestStatus } | null>(null);
  const checkout = useMemo(
    () => (wallet && fit ? wallet.checkout(fit) : undefined),
    [wallet, fit],
  );
  const current = useRef<BrowserWallet | null>(null),
    mounted = useRef(false),
    locked = useRef(false),
    channelVersion = useRef(0);
  useEffect(() => {
    mounted.current = true;
    let alive = true;
    void establishSession()
      .then(() => api<Network>("checkout/network"))
      .then(async (value) => {
        await preparePaymentWallet(value.actor);
        const mode = await walletMode(value.actor);
        if (alive) {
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
    let reading = false;
    const refresh = async () => {
      if (document.hidden || reading) return;
      reading = true;
      const version = ++channelVersion.current;
      try {
        const result = await wallet.balances();
        if (alive && channelVersion.current === version) {
          setChannels(result.channels);
          setLoadingChannels(false);
          setChannelError(false);
        }
      } catch {
        if (alive && channelVersion.current === version) {
          setLoadingChannels(false);
          setChannelError(true);
        }
      } finally {
        reading = false;
      }
    };
    void refresh();
    const timer = setInterval(refresh, 7000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [wallet]);
  useEffect(() => {
    const peer = network?.peer;
    if (!wallet || !peer) return;
    let active = true, reading = false, nextAttempt = 0;
    const refresh = async () => {
      if (document.hidden || reading) return;
      reading = true;
      try {
        const connected = navigator.onLine && await wallet.peerConnected(peer);
        if (!active) return;
        setOnline(connected);
        if (!connected) {
          setCheckedRequest(null);
          if (navigator.onLine && Date.now() >= nextAttempt) {
            nextAttempt = Date.now() + 30_000;
            await wallet.connect(peer);
            if (active) setOnline(navigator.onLine);
          }
        }
      } catch {
        if (active) { setOnline(false); setCheckedRequest(null); }
      } finally { reading = false; }
    };
    const onOffline = () => { setOnline(false); setCheckedRequest(null); };
    const onReturn = () => { if (!document.hidden) void refresh(); };
    void refresh();
    const timer = setInterval(refresh, 7_000);
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    window.addEventListener("online", onReturn);
    window.addEventListener("offline", onOffline);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("online", onReturn);
      window.removeEventListener("offline", onOffline);
    };
  }, [wallet, network]);
  useEffect(() => {
    if (!network || !wallet) return;
    let alive = true;
    let sequence = 0;
    const active = new Map<string, number>();
    const refresh = (force = false) => {
      if (document.hidden) return;
      for (const asset of network.assets) {
        if (!force && active.has(asset.resource)) continue;
        const ticket = ++sequence;
        active.set(asset.resource, ticket);
        void wallet.onchainBalance(asset).catch(() => null).then((value) => {
          if (active.get(asset.resource) !== ticket) return;
          active.delete(asset.resource);
          if (alive && current.current === wallet) {
            setBalances(previous => ({ ...previous, [asset.resource]: value }));
          }
        });
      }
    };
    refresh();
    const onReturn = () => refresh(true);
    const timer = setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [network, wallet, balanceRead]);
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
  const selected = asset && assetChannels(channels, asset);
  const selectedSymbol = asset ? symbolOf(asset) : "";
  const offersCwbtcFaucet = network?.assets.some(a => a.network === "CKB testnet" && a.symbol === "CWBTC" &&
    a.decimals === 8 && matchesAssetScript(cwbtcTypeScript, a.typeScript));
  const hasOpening = !!selected?.openings.length;
  const waitingForState = submitted.some(request => request.resource === assetId);
  const checking = loadingChannels || channelError;
  const capacity = selected && !checking ? selected.capacity : null;
  const blockFunding = checking || hasOpening || waitingForState || !!selected?.unresolved;
  const receiveOnly = direction === "receive" && !!asset?.typeScript;
  useEffect(() => {
    if (!network || checking || !submitted.length) return;
    const pending = submitted.filter(request => {
      const token = network.assets.find(a => a.resource === request.resource);
      if (!token) return false;
      const { rows } = assetChannels(channels, token);
      return !rows.some(c => c.channel_id === request.id || !request.knownIds.includes(c.channel_id));
    });
    if (pending.length !== submitted.length) setSubmitted(pending);
  }, [channels, network, checking, submitted]);
  function selectAsset(resource: string) {
    setCheckedRequest(null);
    setAssetId(resource);
    setQuantity("");
    setReview(false);
    setCloseId("");
  }
  function announce(message: string) {
    setNotice(message);
    notify(message, "success");
  }
  function setupChannel(selected: FiberAsset, needed: "send" | "receive", leg?:string, amount?:string) {
    selectAsset(selected.resource);
    setDirection(needed);
    if (leg && fit && amount) {
      setWanted(undefined);setCapacityTarget(humanUnits(amount,selected.decimals));setCapacityScope({kind:"fit",id:fit,leg});setPanel("capacity");return;
    }
    const state = assetChannels(channels, selected);
    const hasRequest = state.openings.length > 0 || submitted.some(request => request.resource === selected.resource);
    setPanel(needed === "receive" || checking || hasRequest || state.unresolved ? "channels" : "fund");
  }
  function closePanel() {
    setPanel(null);
    setCheckedRequest(null);
    setCloseId("");
    setReview(false);
  }
  async function copyDetails(reference?: string) {
    if (!wallet || !asset) return;
    await run("copy-channel", async () => {
      const row = reference && selected?.rows.find(c => c.channel_id === reference);
      const details = [
        "Fiber on CKB testnet · " + symbolOf(asset),
        ...(reference ? ["Channel " + reference] : []),
        "Participant node " + wallet.nodeId,
        ...(row ? ["Wallet state " + row.state.state_name + (row.state.state_flags ? " · " + row.state.state_flags : ""),
          ...(row.channel_outpoint ? ["Funding outpoint " + row.channel_outpoint] : [])] : []),
        ...(asset.typeScript ? ["Token type script " + JSON.stringify(asset.typeScript)] : []),
        direction === "receive" ? "Please supply incoming " + symbolOf(asset) + " on the peer’s side." :
          "Please review this " + symbolOf(asset) + " channel on the peer and confirm funding status.",
      ];
      await navigator.clipboard.writeText(details.join("\n"));
      announce(reference ? "Channel request and node ID copied." : "Receiving details copied.");
    });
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
  }
  async function reconnect() {
    const peer = network?.peer;
    if (!wallet || !peer) return;
    await run("connect", async () => {
      await wallet.connect(peer);
      if (wallet === current.current) {
        setOnline(true);
        announce("Connected to the testnet peer.");
      }
    });
  }
  async function reviewRequest(reference: string, clear: boolean) {
    const peer = network?.peer;
    if (!wallet || !peer || !asset) return;
    await run(clear ? "clear-channel" : "check-channel", async () => {
      if (!clear) {
        const status = await wallet.checkChannelRequest(peer, reference, asset);
        if (status === "offline") setOnline(false);
        setCheckedRequest({ id: reference, status });
        return;
      }
      setCheckedRequest(null);
      const result = await wallet.clearChannelRequest(peer, reference, asset);
      channelVersion.current++;
      setChannels(result.channels);
      setSubmitted(previous => previous.filter(r => r.id !== reference));
      setQuantity("");
      closePanel();
      announce(symbolOf(asset) + " request cleared. Choose how to fund the new channel.");
    });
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
    setChannelError(false);
    setBalances({});
    setOnline(null);
    setCheckedRequest(null);
  }
  function channelGuidance() {
    if (channelError) return "Channel details are unavailable. The wallet will check again.";
    if (!capacity || !selected) return "Checking this asset’s channels…";
    if (waitingForState) return "Request submitted. Checking its status on Fiber.";
    if (hasOpening) {
      if (online === false) return "Reconnect this wallet to check its channel request.";
      const awaiting = selected.openings.every(c => channelStage(c) === "awaiting-peer");
      const message = awaiting ? selectedSymbol + " channel awaiting peer acceptance." :
        selectedSymbol + " channel funding is in progress.";
      return capacity.ready ? message + " Ready channels remain usable." : message;
    }
    if (!network?.peer) return "A testnet peer must be configured to open a channel.";
    if (selected.unresolved) return "Review this channel’s status before opening another.";
    if (!capacity.ready && selected.rows.some(c => channelStage(c) === "disabled")) return "This channel is disabled. Review the channel details.";
    if (!capacity.ready && asset?.typeScript) return "Paying CKB for " + selectedSymbol +
      "? Set up receiving capacity. Providing " + selectedSymbol + "? Fund your side to send it.";
    if (!capacity.ready) return "To send, fund your side of a channel. To receive, the peer funds its side.";
    return "Your side funds outgoing payments. The peer’s side funds incoming payments.";
  }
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
          channels={checking ? undefined : channels} onSetupChannel={setupChannel}/>
      )}
      {network && wallet && <>
        {currencyOrder && <section className="wallet-order-capacity">
          <CapacitySetup wallet={wallet} peer={network.peer} assets={network.assets} scope={{kind:"order",id:currencyOrder}} onApproval={setOrderApproval}/>
          {OrderWallet && <OrderWallet id={currencyOrder} wallet={wallet} prepareCapacity={async()=>{
            if(!orderApproval)throw Error("Wait for the wallet capacity check.");
            await orderApproval.confirm();
          }}/>}
        </section>}
        <section className="wallet-ledger" aria-labelledby="wallet-balance">
          <div className="wallet-ledger-head"><h2 id="wallet-balance">On-chain balances</h2>
            <Action className="wallet-refresh" onClick={() => { setBalances({}); setBalanceRead(n => n + 1); }}>Refresh balances</Action></div>
          <dl className="wallet-asset-balances" aria-label="In-app wallet on-chain funds">
            {network.assets.map(a => {
              const balance = balances[a.resource];
              return <div key={a.resource}><dt>{symbolOf(a)}</dt>
                <dd>{balance === undefined ? "Checking…" : balance === null ? "Unavailable" : balance}</dd></div>;
            })}
          </dl>
          {network.assets.some(a => a.symbol === "CWBTC") && <p className="wallet-token-note">Test cWBTC has no monetary value or BTC redemption.</p>}
          <div className="wallet-ledger-tools">
            <a className="ui-action ui-primary" href="/fund-wallet" target="_blank" rel="noreferrer">Add funds</a>
            <Action onClick={() => setPanel("address")}>Receive on-chain</Action>
            <a className="ui-action" href="/fund-wallet?mode=withdraw" target="_blank" rel="noreferrer">Withdraw funds</a>
            <Action onClick={() => setPanel("recovery")}>Wallet recovery</Action>
          </div>
        </section>
        <section className="wallet-rail" aria-labelledby="wallet-rail">
          <div className="wallet-ledger-head"><h2 id="wallet-rail">Fiber channels</h2>
            {network.assets.length > 1 && <label className="wallet-asset-choice"><span className="sr-only">Channel balance asset</span>
              <select disabled={!!busy} value={assetId} onChange={e => selectAsset(e.target.value)}>{network.assets.map(a => <option key={a.resource} value={a.resource}>{symbolOf(a)}</option>)}</select></label>}</div>
          <div className="wallet-capacity-pair">
            <div><span>Can send</span><strong>{capacity && asset ? displayCapacity(capacity.outgoing, asset) : channelError ? "Unavailable" : "Checking…"}</strong></div>
            <div><span>Can receive</span><strong>{capacity && asset ? displayCapacity(capacity.incoming, asset) : channelError ? "Unavailable" : "Checking…"}</strong></div>
          </div>
          <p role="status">{channelGuidance()}</p>
          <span className="wallet-peer-status" data-online={online === true}>{online === null && network.peer ? "Checking peer…" : online ? "Peer connected" : "Peer offline"}</span>
          <div className="wallet-ledger-tools">
            {asset && <Action disabled={!!busy} onClick={()=>{setDirection("receive");setCapacityTarget("");setCapacityScope(null);setWanted(undefined);setPanel("capacity");}}>Set capacity target</Action>}
            {online === false && network.peer && <Action primary disabled={!!busy} onClick={() => void reconnect()}>Connect testnet peer</Action>}
            <Action primary={online === true} disabled={!asset || checking || (!network.peer && !selected?.rows.length) || !!busy}
              onClick={() => { setDirection("send"); setPanel(blockFunding || capacity?.ready || selected?.rows.some(c => channelStage(c) === "disabled") ? "channels" : "fund"); }}>
              {capacity?.ready ? "Manage channels" : hasOpening || waitingForState ? "Review channel request" :
                blockFunding || selected?.rows.some(c => channelStage(c) === "disabled") ? "Channel details" : "Open a payment channel"}</Action>
            {selected?.rows.length && selected.rows.every(c => channelStage(c) === "closed") ?
              <Action onClick={() => { setDirection("send"); setPanel("channels"); }}>Channel history</Action> : null}
            {asset && capacity?.incoming === 0n && <Action onClick={() => setupChannel(asset, "receive")}>Set up receiving capacity</Action>}
            {!!selected?.rows.some(c => c.state.state_name === "ChannelReady") && !blockFunding &&
              <Action disabled={!network.peer || !!busy} onClick={() => { setDirection("send"); setPanel("fund"); }}>Open another channel</Action>}
          </div>
        </section>
        <div className="wallet-session-actions"><Action disabled={!!busy} onClick={() => void run("lock", lock)}>{device ? "Close wallet" : "Lock wallet"}</Action></div>
        {panel && <WalletDialog pending={busy === "channel" && review} title={panel === "capacity" ? "Plan channel capacity" : panel === "fund" ? review ? "Review channel funding" : "Open a payment channel" : panel === "address" ? "Receive on-chain" : panel === "recovery" ? "Wallet recovery" : "Channel details"} onClose={closePanel}>
          {error && <p className="personal-error" role="alert">{error}</p>}
          {panel==="capacity" && asset && <>
            {capacityScope?.kind!=="fit" && <form onSubmit={e=>{
              e.preventDefault();try {
                const amount=units(capacityTarget,asset.decimals).toString(), target={resource:asset.resource,direction,amount};
                setError("");setWanted(target);setCapacityScope({kind:"wallet",id:[asset.resource,direction,amount].join("/")});
              }catch(err){setError((err as Error).message);}
            }}>
              <label>Currency<select value={asset.resource} onChange={e=>{selectAsset(e.target.value);setCapacityTarget("");setCapacityScope(null);}}>
                {network.assets.map(a=><option key={a.resource} value={a.resource}>{symbolOf(a)}</option>)}</select></label>
              <label>Direction<select value={direction} onChange={e=>{setDirection(e.target.value as "send"|"receive");setCapacityScope(null);}}>
                <option value="receive">Receive</option><option value="send">Send</option></select></label>
              <label>Desired capacity · {selectedSymbol}<input required inputMode="decimal" value={capacityTarget}
                onChange={e=>{setCapacityTarget(e.target.value);setCapacityScope(null);}}/></label>
              <Action type="submit">Check required capacity</Action>
            </form>}
            {capacityScope && <CapacitySetup wallet={wallet} peer={network.peer} assets={network.assets} scope={capacityScope} wanted={wanted}/>}
          </>}
          {panel === "fund" && <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run("channel", async () => {
                    if (!network.peer || !asset)
                      throw Error("The channel peer is unavailable.");
                    if (blockFunding) throw Error("Check the existing channel before starting another request.");
                    const n = receiveOnly ? 0n : units(quantity, asset.decimals);
                    if (!review) {
                      setReview(true);
                      return;
                    }
                    const result = await wallet.openChannel(network.peer, asset, n, destination, receiveOnly);
                    setReview(false);
                    setSubmitted(previous => [...previous, { id: result.temporary_channel_id, resource: asset.resource,
                      knownIds: selected?.rows.map(c => c.channel_id) ?? [] }]);
                    setPanel("channels");
                    announce(selectedSymbol + " channel requested. Keep this wallet running until funding confirms.");
                    const version = ++channelVersion.current;
                    const updated = await wallet.balances().catch(() => null);
                    if (updated && version === channelVersion.current && current.current === wallet) {
                      setChannels(updated.channels); setChannelError(false); setLoadingChannels(false);
                    }
                  });
                }}
              >
                <label>
                  Channel asset
                  <select
                    value={assetId}
                    disabled={review || !!busy}
                    onChange={(e) => { selectAsset(e.target.value); setDirection("send"); }}
                  >
                    {network.assets.map((v) => (
                      <option key={v.resource} value={v.resource}>
                        {symbolOf(v)}
                      </option>
                    ))}
                  </select>
                </label>
                {blockFunding ? <div className="checkout-capacity-note"><p>{channelGuidance()}</p>
                  <Action onClick={() => { setReview(false); setPanel("channels"); }}>View channel details</Action></div> : <>
                {!!asset?.typeScript && <fieldset className="wallet-channel-purpose" disabled={review || !!busy}>
                  <legend>Channel funding</legend>
                  <label><input type="radio" name="funding-purpose" checked={!receiveOnly} onChange={() => setDirection("send")} />Fund my side to send</label>
                  <label><input type="radio" name="funding-purpose" checked={receiveOnly} onChange={() => setDirection("receive")} />Receive only</label>
                </fieldset>}
                <p>{receiveOnly ? "You contribute 0 " + selectedSymbol + ". Opening locks a CKB cell reserve and costs a network fee. The peer must accept and fund its side before you can receive." :
                  asset?.typeScript ? "Commit the tokens you want to send. Keep extra test CKB on-chain for the cell reserve and network fee." :
                  "For this pilot, commit 500 test CKB and leave extra on-chain for the network fee."}</p>
                {!receiveOnly && <label>
                  Amount to commit
                  <input
                    required
                    inputMode="decimal"
                    ref={amountField}
                    value={quantity}
                    readOnly={review}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </label>}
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
                {review && <p>Remaining channel funds return to the address above when both sides close the channel.</p>}
                <div className="wallet-row">
                  <Action type="submit" disabled={!!busy || !online}>
                    {busy === "channel" && review ? "Requesting channel…" : review
                      ? receiveOnly ? "Confirm receive-only channel" : "Commit " + quantity + " " + selectedSymbol
                      : "Review channel funding"}
                  </Action>
                  {review && (
                    <Action disabled={!!busy} onClick={() => setReview(false)}>Edit</Action>
                  )}
                </div>
                </>}
              </form>
          </>}
          {panel === "address" && <><p>Send testnet funds to your wallet’s CKB address.</p><code>{wallet.address}</code>
            <div className="wallet-ledger-tools"><Action primary onClick={() => void run("copy", async () => { await navigator.clipboard.writeText(wallet.address); announce("Your receiving address was copied."); })}>Copy my address</Action>
            <a className="ui-action" href="https://faucet.nervos.org/" target="_blank" rel="noreferrer">Get test CKB</a>
            {offersCwbtcFaucet && <a className="ui-action" href="https://faucet-cwbtc.ckb.dev/" target="_blank" rel="noreferrer">Get test cWBTC</a>}</div></>}
          {panel === "recovery" && <><p>Save an encrypted backup of your on-chain deposit key. Keep this browser profile while your Fiber channels are open.</p>
            <div className="wallet-ledger-tools"><a className="ui-action ui-primary" href="/fund-wallet?mode=backup" target="_blank" rel="noreferrer">Back up deposit key</a>
            <a className="ui-action" href="/fund-wallet?mode=recover">Recover on-chain funds</a></div></>}
          {panel === "channels" && asset && selected && <>
            <h3>{selectedSymbol} channels</h3>
            {direction === "receive" && <div className="wallet-receive-guidance">
              <p>To receive {selectedSymbol}, the peer needs that token on its side of a ready channel. Send your node ID and the amount you need to the pilot operator.</p>
              <div className="wallet-row">
                <Action disabled={!!busy} onClick={() => void copyDetails()}>Copy receiving details</Action>
                {network.peer && !blockFunding && asset.typeScript &&
                  <Action onClick={() => { setReview(false); setPanel("fund"); }}>Open receive-only channel</Action>}
                {network.peer && !blockFunding && !asset.typeScript && !capacity?.ready &&
                  <Action onClick={() => { setReview(false); setDirection("send"); setPanel("fund"); }}>Open a payment channel</Action>}
              </div>
            </div>}
            {checking ? <p role="status">{channelGuidance()}</p> : <>
              {submitted.filter(r => r.resource === assetId && !selected.rows.some(c => c.channel_id === r.id)).map(r =>
                <details key={r.id} open>
                  <summary>{selectedSymbol} request submitted</summary>
                  <p>Checking for its first channel update.</p><code>{r.id}</code>
                  <Action disabled={!!busy} onClick={() => void copyDetails(r.id)}>Copy channel request</Action>
                </details>)}
              {selected.rows.length === 0 && !waitingForState && <p>No {selectedSymbol} channels in this wallet.</p>}
              {selected.rows.map(c => {
                const stage = channelStage(c);
                const opening = stage === "opening" || stage === "awaiting-peer";
                const rowCapacity = stage === "ready" ? walletCapacity([c], asset) : null;
                const matchesPeer = !!network.peer &&
                  c.pubkey.toLowerCase().replace(/^0x/, "") === network.peer.pubkey.toLowerCase().replace(/^0x/, "");
                const canCheck = matchesPeer && opening;
                const peerStatus = checkedRequest?.id === c.channel_id ? checkedRequest.status : undefined;
                const canClear = stage === "awaiting-peer" && canCheck && peerStatus === "missing";
                return <details key={c.channel_id} open={opening || undefined}>
                  <summary>{selectedSymbol} channel · {canClear ? "Stalled request" : channelLabels[stage]}</summary>
                  {rowCapacity && <p>{displayCapacity(rowCapacity.outgoing, asset)} available to send · {displayCapacity(rowCapacity.incoming, asset)} available to receive.</p>}
                  {stage === "awaiting-peer" && <p role="status">{online === false || peerStatus === "offline"
                    ? "Reconnect this wallet to check the request."
                    : peerStatus === "missing" ? "The peer has no matching channel. Clear this unsigned request to start again."
                    : peerStatus === "present" ? "The peer has a channel for this asset. Keep this request while funding is checked."
                    : "Check whether the peer has this request before waiting for funding."}</p>}
                  {stage === "opening" && <p role="status">{online === false || peerStatus === "offline"
                    ? "Reconnect this wallet to check funding with the peer."
                    : peerStatus === "missing" ? "The peer has no matching channel. Keep this funding record and copy the channel request for review."
                    : peerStatus === "present" ? "The peer has a matching channel. Keep this wallet open for the next funding update."
                    : "Your wallet is opening this channel. Check with the peer for its current status."}</p>}
                  {stage === "closed" && <p>Closed channel. This reference belongs to your wallet history.</p>}
                  {stage === "closing" && <p>Channel closing. Check for the on-chain confirmation.</p>}
                  {stage === "disabled" && <p>This channel is disabled and cannot carry payments.</p>}
                  {stage === "unknown" && <p>Fiber reports {c.state.state_name}. Check the channel before opening another.</p>}
                  <code>{c.channel_id}</code>
                  <div className="wallet-row">
                    {canCheck && online === false && <Action disabled={!!busy} onClick={() => void reconnect()}>Connect testnet peer</Action>}
                    {canCheck && online !== false && <Action aria-disabled={!!busy}
                      onClick={() => { if (!busy) void reviewRequest(c.channel_id, canClear); }}>
                      {busy === "check-channel" ? "Checking with peer…" : busy === "clear-channel" ? "Clearing request…" :
                        canClear ? "Clear stalled request" : "Check with peer"}
                    </Action>}
                    {opening && <Action disabled={!!busy} onClick={() => void copyDetails(c.channel_id)}>Copy channel request</Action>}
                    {c.state.state_name === "ChannelReady" && <Action disabled={!!busy} onClick={() => void run("close", async () => {
                      if (closeId !== c.channel_id) { setCloseId(c.channel_id); return; }
                      await wallet.closeChannel(c.channel_id);
                      setCloseId("");
                      announce("Channel closure requested. Follow the on-chain confirmation.");
                    })}>{closeId === c.channel_id ? "Confirm closure to return address" : "Close channel to my return address"}</Action>}
                  </div>
                </details>;
              })}
            </>}
            <details><summary>My Fiber node ID</summary><code>{wallet.nodeId}</code>
              <Action onClick={() => void run("copy-node", async () => { await navigator.clipboard.writeText(wallet.nodeId); announce("Node ID copied."); })}>Copy node ID</Action></details>
          </>}
        </WalletDialog>}
      </>}
    </main></AppShell>
  );
}
