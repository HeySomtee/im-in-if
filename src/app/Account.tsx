import { lazy, Suspense, useState, useEffect, useRef } from "react";
import { Action, GlassPanel } from "../design/system";
import {
  api,
  AppShell,
  ErrorNotice,
  PageFooter,
  useRemote,
} from "./navigation";
import type { ParticipantStatus } from "../server/participants";
import type { AccountSnapshot } from "../server/accounts";
import "./account.css";
const Wallet = lazy(() => import("./CkbWallet"));
export function Account() {
  const state = useRemote<AccountSnapshot & { participation: ParticipantStatus }>("account"),
    [invitation, setInvitation] = useState(""),
    [key, setKey] = useState(""),
    [saved, setSaved] = useState(false),
    [restore, setRestore] = useState(""),
    [switchAccount, setSwitchAccount] = useState(false),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [walletMode, setWalletMode] = useState<"link" | "signin" | null>(null),
    [signout, setSignout] = useState(false),
    [removeKey, setRemoveKey] = useState("");
  async function act(
    name: string,
    work: () => Promise<unknown>,
    reload = false,
  ) {
    if (busy) return;
    setBusy(name);
    setError("");
    setNotice("");
    try {
      await work();
      if (reload) {
        location.hash = "#account";
        location.reload();
        return;
      }
      state.refresh();
      setNotice(
        name === "recovery"
          ? "Recovery key saved. Keep your private copy."
          : name === "unlink"
            ? "Wallet removed and other browsers signed out. You can link a replacement."
            : "Other browser sessions signed out.",
      );
      setRemoveKey("");
      if (name === "recovery") {
        setKey("");
        setSaved(false);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  function generate() {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    setKey([...bytes].map((b) => b.toString(16).padStart(2, "0")).join(""));
    setSaved(false);
  }
  const walletPanel = useRef<HTMLElement>(null);
  const returnHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (walletMode) {
      walletPanel.current?.focus();
      walletPanel.current?.scrollIntoView({ block: "nearest" });
    }
  }, [walletMode]);
  const account = state.data;
  return (
    <AppShell personal>
      <main className="app-page account-page">
        <a className="app-back" href="#me">
          ← Your exchange
        </a>
        <div className="app-heading">
          <div>
            <h1>Account access</h1>
            <p>Keep your exchange with you.</p>
          </div>
        </div>
        {state.error && (
          <ErrorNotice message={state.error} retry={state.refresh} />
        )}
        {error && <ErrorNotice message={error} />}
        {notice && (
          <p className="account-notice" role="status">
            {notice}
          </p>
        )}
        {!account && !state.error && (
          <p role="status">Checking account access…</p>
        )}
        {account?.participation.required && (
          <section className="account-participation" aria-labelledby="participation-title">
            <div>
              <h2 id="participation-title">{account.participation.admitted ? "Participant access active" : "Join this testnet release"}</h2>
              <p>{account.participation.admitted ? "Save a recovery method below to keep your access on another device." : "You can browse freely. Enter your invitation to post IFs, use AI and approve your own exchanges."}</p>
            </div>
            {!account.participation.admitted && <form onSubmit={event => {
              event.preventDefault();
              void act("join", () => api("participants/claim", {code:invitation.trim()}), true);
            }}>
              <label className="account-field">Participant invitation
                <input type="password" required autoComplete="off" maxLength={64} spellCheck={false} value={invitation} onChange={event => setInvitation(event.target.value)} disabled={!!busy} />
              </label>
              <Action type="submit" primary disabled={!!busy || !invitation.trim()}>{busy === "join" ? "Joining…" : "Join release"}</Action>
              <p>Already joined? <button type="button" className="account-signin-jump" onClick={() => { returnHeading.current?.focus(); returnHeading.current?.scrollIntoView({block:"start"}); }}>Sign in</button> to recover your existing access.</p>
            </form>}
          </section>
        )}
        {account && (
          <div className="account-grid">
            <GlassPanel label="Keep access to your exchange">
              <div className="account-content">
                <h2>
                  {account.recoveryReady || account.wallet
                    ? "Your account is recoverable"
                    : "Keep a way back"}
                </h2>
                <p>
                  Published IFs, approvals and your paired Fiber node stay with
                  this account. Drafts stay on this device, separate for each
                  account.
                </p>
                <dl className="account-status">
                  <div>
                    <dt>Recovery key</dt>
                    <dd>{account.recoveryReady ? "Saved" : "Not set"}</dd>
                  </div>
                  <div>
                    <dt>Signing wallet</dt>
                    <dd>{account.wallet ? "Linked" : "Not linked"}</dd>
                  </div>
                  <div>
                    <dt>Active browsers</dt>
                    <dd>{account.sessions}</dd>
                  </div>
                </dl>
                <h3>
                  {account.recoveryReady
                    ? "Replace recovery key"
                    : "Save a recovery key"}
                </h3>
                <p>
                  Anyone with this key can access your account, including its
                  paired testnet node. Keep it in a password manager.
                </p>
                {key ? (
                  <>
                    <label className="account-field">
                      New recovery key
                      <textarea
                        rows={3}
                        readOnly
                        value={key}
                        spellCheck={false}
                        aria-label="New recovery key"
                      />
                    </label>
                    <label className="account-check">
                      <input
                        type="checkbox"
                        checked={saved}
                        onChange={(e) => setSaved(e.target.checked)}
                        disabled={!!busy}
                      />
                      <span>
                        I saved this key privately.{" "}
                        {account.recoveryReady &&
                          "The old key will stop working."}
                      </span>
                    </label>
                    <div className="account-actions">
                      <Action
                        primary
                        disabled={!saved || !!busy}
                        onClick={() =>
                          void act("recovery", () =>
                            api("account/recovery", {
                              key,
                              revision: account.revision,
                              confirm: true,
                            }),
                          )
                        }
                      >
                        {busy === "recovery" ? "Saving…" : "Activate saved key"}
                      </Action>
                      <Action disabled={!!busy} onClick={() => setKey("")}>
                        Cancel
                      </Action>
                    </div>
                  </>
                ) : (
                  <Action primary disabled={!!busy} onClick={generate}>
                    {account.recoveryReady
                      ? "Generate replacement key"
                      : "Generate recovery key"}
                  </Action>
                )}
                <div className="account-divider">
                  <h3>Wallet sign in</h3>
                  <p>
                    {account.wallet
                      ? "Your linked wallet can restore this account with a new message signature."
                      : "Link JoyID, UTXO Global or another supported signing wallet."}
                  </p>
                  {account.wallet && (
                    <details>
                      <summary>Replace or remove this wallet</summary>
                      <p>
                        Use your saved recovery key to remove the wallet and
                        sign out other browsers. You can then link a
                        replacement.
                      </p>
                      <label className="account-field">
                        Saved recovery key
                        <input
                          type="password"
                          autoComplete="off"
                          value={removeKey}
                          maxLength={64}
                          onChange={(e) => setRemoveKey(e.target.value)}
                        />
                      </label>
                      <Action
                        disabled={
                          !!busy ||
                          !account.recoveryReady ||
                          removeKey.trim().length !== 64
                        }
                        onClick={() =>
                          void act("unlink", () =>
                            api("account/wallet/remove", {
                              key: removeKey,
                              confirm: true,
                            }),
                          )
                        }
                      >
                        Remove linked wallet
                      </Action>
                      {!account.recoveryReady && (
                        <p>Save a recovery key first.</p>
                      )}
                    </details>
                  )}
                  {!account.wallet && (
                    <Action
                      disabled={!!busy}
                      onClick={() =>
                        setWalletMode(walletMode === "link" ? null : "link")
                      }
                    >
                      {walletMode === "link"
                        ? "Close wallet chooser"
                        : "Link a signing wallet"}
                    </Action>
                  )}
                </div>
              </div>
            </GlassPanel>
            <section
              className="account-secondary"
              aria-label="Return and manage sessions"
            >
              <h2 ref={returnHeading} tabIndex={-1} className="account-return-heading">Return to your account</h2>
              <p>
                Sign in switches this browser to your existing account. Accounts
                are never merged. Save access to this account first if you need
                it later.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void act(
                    "restore",
                    () =>
                      api("account/restore", {
                        key: restore.trim(),
                        confirm: switchAccount,
                      }),
                    true,
                  );
                }}
              >
                <label className="account-field">
                  Recovery key
                  <input
                    type="password"
                    autoComplete="off"
                    value={restore}
                    maxLength={64}
                    spellCheck={false}
                    onChange={(e) => setRestore(e.target.value)}
                    required
                  />
                </label>
                <label className="account-check">
                  <input
                    type="checkbox"
                    checked={switchAccount}
                    onChange={(e) => setSwitchAccount(e.target.checked)}
                  />
                  <span>Switch to the recovered account.</span>
                </label>
                <Action
                  primary
                  type="submit"
                  disabled={
                    !!busy || !switchAccount || restore.trim().length !== 64
                  }
                >
                  {busy === "restore"
                    ? "Signing in…"
                    : "Sign in with recovery key"}
                </Action>
              </form>
              <Action
                disabled={!!busy}
                onClick={() =>
                  setWalletMode(walletMode === "signin" ? null : "signin")
                }
              >
                {walletMode === "signin"
                  ? "Close wallet chooser"
                  : "Sign in with linked wallet"}
              </Action>
              <div className="account-divider">
                <h2>Browser sessions</h2>
                <p>
                  Sign out other browsers if a device is lost. Saved IFs and
                  agreements remain intact.
                </p>
                <Action
                  disabled={!!busy || account.sessions < 2}
                  onClick={() =>
                    void act("revoke", () => api("account/revoke", {}))
                  }
                >
                  Sign out other browsers
                </Action>
                <label className="account-check">
                  <input
                    type="checkbox"
                    checked={signout}
                    onChange={(e) => setSignout(e.target.checked)}
                  />
                  <span>
                    {account.recoveryReady || account.wallet
                      ? "I have a way to sign back in."
                      : "I understand I cannot return without a saved recovery method."}
                  </span>
                </label>
                <Action
                  disabled={!!busy || !signout}
                  onClick={() =>
                    void act(
                      "signout",
                      () => api("account/signout", { confirm: true }),
                      true,
                    )
                  }
                >
                  Sign out this browser
                </Action>
              </div>
            </section>
          </div>
        )}
        {walletMode && (
          <section
            ref={walletPanel}
            tabIndex={-1}
            className="account-wallet"
            aria-label={
              walletMode === "link" ? "Link wallet" : "Wallet sign in"
            }
          >
            <Suspense fallback={<p role="status">Loading wallet chooser…</p>}>
              <Wallet key={walletMode} accountMode={walletMode} />
            </Suspense>
          </section>
        )}
        <PageFooter />
      </main>
    </AppShell>
  );
}
