import { useEffect, useState } from "react";
import { Action } from "../design/system";
import { shortWalletAddress } from "./WalletAddress";
import { api } from "./navigation";
import {
  connectWallet,
  disconnectWallet,
  discoverWallets,
  useWalletConnection,
} from "./wallet-connection";

export default function CkbWallet({
  accountMode,
  afterSignIn = "#account",
}: {
  accountMode?: "link" | "signin";
  afterSignIn?: string;
} = {}) {
  const wallet = useWalletConnection();
  const [signing, setSigning] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    void discoverWallets().catch(() => {});
  }, []);
  async function prove() {
    const active = wallet.active;
    if (!active || !accountMode || signing) return;
    setSigning(true);
    setError("");
    try {
      const challenge = await api<{ id: string; message: string }>(
        "account/wallet/challenge",
        { mode: accountMode },
      );
      const address = await active.info.signer.getRecommendedAddress();
      if (address !== wallet.address)
        throw Error("Your wallet account changed. Reconnect before signing.");
      const signature = await active.info.signer.signMessage(challenge.message);
      if ((await active.info.signer.getRecommendedAddress()) !== address)
        throw Error(
          "Your wallet account changed during signing. Please try again.",
        );
      await api("account/wallet/verify", { id: challenge.id, signature });
      location.hash = afterSignIn;
      location.reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSigning(false);
    }
  }
  return (
    <section className="ckb-wallet" aria-label="CKB wallet connection">
      {(error || wallet.error) && (
        <p className="live-error" role="alert">
          {error || wallet.error}
        </p>
      )}
      {wallet.active ? (
        <div className="ckb-wallet-actions">
          {accountMode && (
            <>
              <p>
                {wallet.active.wallet} · {shortWalletAddress(wallet.address)}
              </p>
              <p>
                Sign a message to{" "}
                {accountMode === "link"
                  ? "link this wallet to your account"
                  : "sign in to your account"}
                .
              </p>
              <Action
                disabled={signing || wallet.busy}
                onClick={() => void prove()}
              >
                {signing
                  ? "Waiting for signature…"
                  : accountMode === "link"
                    ? "Sign to link this wallet"
                    : "Sign in with this wallet"}
              </Action>
            </>
          )}
          <Action
            disabled={signing || wallet.busy}
            onClick={() =>
              void disconnectWallet()
                .then(() => {
                  if (!accountMode) return api("wallet/disconnect", {});
                })
                .catch(() =>
                  setError(
                    "Wallet disconnected. Account proof could not be cleared.",
                  ),
                )
            }
          >
            Disconnect wallet
          </Action>
        </div>
      ) : (
        <div className="ckb-wallet-options">
          {wallet.choices.map((choice) => (
            <Action
              key={choice.wallet + choice.info.name}
              disabled={wallet.busy || signing}
              onClick={() => void connectWallet(choice)}
            >
              <span>{choice.wallet}</span>
              <small>
                {wallet.busy
                  ? "Connecting…"
                  : choice.install
                    ? "Get wallet"
                    : choice.info.name}
              </small>
            </Action>
          ))}
          {wallet.discoveryFailed ? (
            <Action onClick={() => void discoverWallets().catch(() => {})}>
              Try again
            </Action>
          ) : (
            !wallet.choices.length && <p role="status">Finding wallets…</p>
          )}
        </div>
      )}
    </section>
  );
}
