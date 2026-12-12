import { api as appApi } from "./navigation";
import { ccc } from "@ckb-ccc/ccc";
import { useEffect, useRef, useState } from "react";
import { Action } from "../design/system";
type Choice = { wallet: string; info: ccc.SignerInfo };
type Challenge = { id: string; message: string; expires: number };
function api(path: string, data?: unknown, accountMode?: "link"|"signin"):Promise<any> {
 return appApi((accountMode?"account/wallet":"wallet")+path,accountMode && path==="/challenge" ? {mode:accountMode} : data);
}
export default function CkbWallet({ accountMode, afterSignIn = "#account" }: { accountMode?: "link" | "signin"; afterSignIn?: string } = {}) {
  const call = (path: string, data?: unknown) => accountMode && path==="/disconnect" ? Promise.resolve({}) : api(path,data,accountMode);
  const [choices, setChoices] = useState<Choice[]>([]),
    [active, setActive] = useState<Choice | null>(null),
    [address, setAddress] = useState(""),
    [balance, setBalance] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(""),
    [verified, setVerified] = useState(false),
    [challenge, setChallenge] = useState<Challenge | null>(null);
  const epoch = useRef(0),
    current = useRef<Choice | null>(null),
    replaced = useRef<(() => void) | null>(null);
  useEffect(() => {
    const owner = ccc.ClientPublicTestnet.open({
        urls: ["https://testnet.ckbapp.dev/"],
      }),
      controller = new ccc.SignersController();
    let live = true;
    void controller
      .refresh(
        owner.value,
        (wallets) => {
          if (live)
            setChoices(
              wallets
                .flatMap((w) =>
                  w.signers.map((info) => ({ wallet: w.name, info })),
                )
                .sort(
                  (a, b) =>
                    (a.wallet.startsWith("JoyID") ? -1 : 0) -
                      (b.wallet.startsWith("JoyID") ? -1 : 0) ||
                    a.wallet.localeCompare(b.wallet),
                ),
            );
        },
        {
          name: "I\u2019m In If",
          icon: location.origin + "/assets/wallet-mark.svg",
        },
      )
      .catch(() => {
        if (live)
          setError("Wallet discovery failed. Close this panel and try again.");
      });
    return () => {
      live = false;
      epoch.current++;
      controller.disconnect();
      replaced.current?.();
      void current.current?.info.signer.disconnect().catch(() => {});
      void owner.dispose().catch(() => {});
    };
  }, []);
  async function connect(choice: Choice) {
    if (busy) return;
    const ticket = ++epoch.current;
    setBusy(choice.wallet);
    setError("");
    setVerified(false);
    setChallenge(null);
    try {
      await choice.info.signer.connect();
      if (choice.info.signer instanceof ccc.SignerDummy) return;
      const value = await choice.info.signer.getRecommendedAddress();
      if (!value.startsWith("ckt1"))
        throw Error("Select a CKB testnet account in your wallet.");
      if (ticket !== epoch.current) return;
      replaced.current?.();
      if (current.current && current.current !== choice)
        void current.current.info.signer.disconnect().catch(() => {});
      current.current = choice;
      setActive(choice);
      setAddress(value);
      setBalance("");
      replaced.current = choice.info.signer.onReplaced(() => {
        epoch.current++;
        current.current = null;
        setActive(null);
        setAddress("");
        setBalance("");
        setVerified(false);
        setChallenge(null);
        setBusy("");
        setError(
          "Wallet account changed. Reconnect to review the new account.",
        );
        void call("/disconnect", {}).catch(() => {});
      });
      const next = await call("/challenge", {});
      if (ticket === epoch.current) setChallenge(next);
      void choice.info.signer
        .getBalance()
        .then((n) => {
          if (ticket === epoch.current)
            setBalance(ccc.fixedPointToString(n) + " CKB");
        })
        .catch(() => {
          if (ticket === epoch.current) setBalance("Balance unavailable");
        });
    } catch (err) {
      if (ticket === epoch.current) setError((err as Error).message);
    } finally {
      if (ticket === epoch.current) setBusy("");
    }
  }
  async function prove() {
    if (!active || !challenge || busy) return;
    if (Date.now() > challenge.expires) {
      setChallenge(null);
      setError("The proof expired. Prepare a new wallet proof.");
      return;
    }
    const ticket = epoch.current;
    setBusy("proof");
    setError("");
    try {
      const signature = await active.info.signer.signMessage(challenge.message);
      if (ticket !== epoch.current) return;
      await call("/verify", { id: challenge.id, signature });
      if (ticket === epoch.current) {
        if(accountMode) { location.hash=afterSignIn; location.reload(); }
        else setVerified(true);
      }
    } catch (err) {
      if (ticket === epoch.current) setError((err as Error).message);
    } finally {
      if (ticket === epoch.current) {
        setBusy("");
        setChallenge(null);
      }
    }
  }
  async function disconnect() {
    epoch.current++;
    replaced.current?.();
    replaced.current = null;
    const old = current.current;
    current.current = null;
    setActive(null);
    setAddress("");
    setBalance("");
    setVerified(false);
    setChallenge(null);
    setBusy("");
    try {
      await old?.info.signer.disconnect().catch(() => {});
      await call("/disconnect", {});
    } catch {
      setError(
        "Disconnected locally. Server proof could not be cleared; retry when online.",
      );
    }
  }
  const rank = (c: Choice) =>
    c.info.name === "CKB"
      ? 0
      : c.info.signer.type === ccc.SignerType.EVM
        ? 1
        : c.info.name.includes("Testnet")
          ? 2
          : 3;
  const defaults = [...new Set(choices.map((c) => c.wallet))]
    .map(
      (name) =>
        choices
          .filter((c) => c.wallet === name)
          .sort((a, b) => rank(a) - rank(b))[0],
    )
    .sort(
      (a, b) =>
        (a.wallet.startsWith("JoyID")
          ? 0
          : a.wallet.startsWith("UTXO")
            ? 1
            : 2) -
        (b.wallet.startsWith("JoyID")
          ? 0
          : b.wallet.startsWith("UTXO")
            ? 1
            : 2),
    );
  return (
    <section className="ckb-wallet" aria-label="CKB wallet connection">
      <h3>{active ? active.wallet : "Connect a CKB wallet"}</h3>
      <p className="live-note">
        CKB testnet. JoyID, UTXO Global and compatible CKB wallets.
      </p>
      <p className="live-note">
        {accountMode ? "A message signature links or restores your account. It never authorizes a payment. Sign in switches accounts; it does not merge them." : "Your wallet keeps its keys. This connection does not fund a channel or send a payment. Fiber uses the separately paired local testnet node below."}
      </p>
      {error && (
        <p className="live-error" role="alert">
          {error}
        </p>
      )}
      {active ? (
        <>
          <dl>
            <div>
              <dt>CKB address</dt>
              <dd>{address}</dd>
            </div>
            <div>
              <dt>On-chain balance</dt>
              <dd>{balance || "Loading balance\u2026"}</dd>
            </div>
          </dl>
          <p className="live-note">
            {verified
              ? "Wallet ownership verified for this browser."
              : (accountMode ? "Review the account message in your wallet before signing." : "Connect only shares your address. Verify ownership with a message signature.")}
          </p>
          <div className="ckb-wallet-actions">
            {!verified &&
              (challenge ? (
                <Action disabled={!!busy} onClick={() => void prove()}>
                  {busy === "proof"
                    ? "Waiting for signature\u2026"
                    : (accountMode==="link" ? "Sign to link this wallet" : accountMode==="signin" ? "Sign in with this wallet" : "Verify wallet ownership")}
                </Action>
              ) : (
                <Action
                  disabled={!!busy}
                  onClick={() => {
                    void call("/challenge", {})
                      .then(setChallenge)
                      .catch(() =>
                        setError("Could not prepare a wallet challenge."),
                      );
                  }}
                >
                  Prepare wallet proof
                </Action>
              ))}
            <Action disabled={!!busy} onClick={() => void disconnect()}>
              Disconnect CKB wallet
            </Action>
          </div>
        </>
      ) : (
        <div className="ckb-wallet-options">
          {defaults.map((c) => (
            <Action
              key={c.wallet + c.info.name}
              disabled={!!busy}
              onClick={() => void connect(c)}
            >
              <span>{c.wallet}</span>
              <small>
                {busy === c.wallet
                  ? "Connecting\u2026"
                  : c.info.signer instanceof ccc.SignerDummy
                    ? "Get wallet"
                    : c.info.name}
              </small>
            </Action>
          ))}
          {!choices.length && (
            <p className="live-note">Discovering wallets...</p>
          )}
        </div>
      )}
    </section>
  );
}
