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
import { walletRecord } from "./wallet-vault";
import { api, establishSession, safeReturnHash } from "./navigation";
import { assetAmount } from "./asset-display";
import { watchTrades } from "./live";
import type { Channel } from "@nervosnetwork/fiber-js";

type Network = { actor: string; assets: FiberAsset[]; peer: Peer | null };
export default function PersonalWallet() {
  const params = new URLSearchParams(location.search),
    fit = params.get("fit"),
    back = safeReturnHash(params.get("back")) || "#me";
  const [balance, setBalance] = useState<string | null | undefined>(undefined),
    [pendingRef, setPendingRef] = useState("");
  const [network, setNetwork] = useState<Network | null>(null),
    [saved, setSaved] = useState(false),
    [pass, setPass] = useState(""),
    [repeat, setRepeat] = useState("");
  const [wallet, setWallet] = useState<BrowserWallet | null>(null),
    [channels, setChannels] = useState<Channel[]>([]);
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
        const exists = !!(await walletRecord("identity/" + value.actor));
        const previous = await walletRecord<string>(
          "latest-channel/" + value.actor,
        );
        if (alive) {
          setPendingRef(previous ?? "");
          setNetwork(value);
          setSaved(exists);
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
            if (alive) setChannels(r.channels);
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
  async function unlock() {
    if (!network) return;
    if (!saved && pass !== repeat)
      throw Error("The two wallet passphrases must match.");
    let next: BrowserWallet;
    try {
      next = await openWallet(network.actor, pass, !saved, network.assets);
    } catch (e) {
      setSaved(!!(await walletRecord("identity/" + network.actor)));
      throw e;
    }
    if (!mounted.current) {
      await next.stop();
      return;
    }
    current.current = next;
    setDestination(next.address);
    setReview(false);
    setWallet(next);
    setSaved(true);
    setPass("");
    setRepeat("");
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
  async function lock() {
    await wallet?.stop();
    current.current = null;
    setWallet(null);
    setChannels([]);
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
        <h1>Your payment wallet</h1>
        <p>
          Use your own testnet funds for an exchange. The wallet runs in this
          browser.
        </p>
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
          <h2>{saved ? "Unlock this wallet" : "Create a testnet wallet"}</h2>
          <p>
            {saved
              ? "Use the passphrase for this browser’s payment wallet."
              : "Choose a wallet passphrase and keep this browser profile. Clearing site data removes the wallet and its live channel state. Your app account recovery code restores account access only."}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run("wallet", unlock);
            }}
          >
            <label>
              Wallet passphrase
              <input
                type="password"
                autoComplete={saved ? "current-password" : "new-password"}
                minLength={saved ? 1 : 12}
                required
                value={pass}
                onChange={(e) => setPass(e.target.value)}
              />
            </label>
            {!saved && (
              <label>
                Confirm wallet passphrase
                <input
                  type="password"
                  autoComplete="new-password"
                  required
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value)}
                />
              </label>
            )}
            <Action primary type="submit" disabled={!!busy}>
              {busy
                ? "Starting wallet…"
                : saved
                  ? "Unlock wallet"
                  : "Create wallet"}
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
            <h2>Funding and channels</h2>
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
            <details>
              <summary>Fund my payment wallet</summary>
              <p>
                Transfer testnet CKB from JoyID, UTXO Global or another CKB
                wallet to this personal on-chain address. For a token channel,
                send the matching testnet token here as well.
              </p>
              <code>{wallet.address}</code>
              <div className="wallet-row">
                <a
                  href="/fund-wallet"
                  target="_blank"
                  rel="noreferrer"
                  className="ui-action"
                >
                  Fund with a CKB wallet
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
            </details>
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
                      "Channel requested. Wait for peer acceptance and on-chain confirmation before spending.",
                    );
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
            {pendingRef && (
              <details open={channels.length === 0 || undefined}>
                <summary>Requested channel</summary>
                <p>
                  Give the pilot operator these public details to review your
                  channel and arrange receiving capacity.
                </p>
                <code>{pendingRef}</code>
                <Action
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
              Lock wallet
            </Action>
          </section>
        </>
      )}
    </main>
  );
}
