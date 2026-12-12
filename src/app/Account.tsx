import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Action } from "../design/system";
import type { ParticipantStatus } from "../server/participants";
import type { AccountSnapshot } from "../server/accounts";
import {
  api,
  AppShell,
  ErrorNotice,
  PageFooter,
  useRemote,
} from "./navigation";
import "./account.css";

const Wallet = lazy(() => import("./CkbWallet"));
export function Account({ next = "" }: { next?: string }) {
  const state = useRemote<
    AccountSnapshot & { participation: ParticipantStatus }
  >("account");
  const [invitation, setInvitation] = useState(""),
    [key, setKey] = useState(""),
    [saved, setSaved] = useState(false);
  const [restore, setRestore] = useState(""),
    [switchAccount, setSwitchAccount] = useState(false);
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [walletMode, setWalletMode] = useState<"link" | "signin" | null>(null);
  const [signout, setSignout] = useState(false),
    [removeKey, setRemoveKey] = useState("");
  const walletPanel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (walletMode) walletPanel.current?.focus();
  }, [walletMode]);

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
        location.hash = name === "signout" ? "#account" : next || "#me";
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
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }
  function generate() {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    setKey(
      [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join(""),
    );
    setSaved(false);
  }
  const account = state.data;
  const guest =
    account?.participation.required && !account.participation.admitted;
  const canReturn = account?.recoveryReady || !!account?.wallet;
  function walletChooser(mode: "link" | "signin") {
    return (
      <>
        <Action
          disabled={!!busy}
          onClick={() => setWalletMode(walletMode === mode ? null : mode)}
        >
          {walletMode === mode ? "Close wallet chooser" : "Choose a wallet"}
        </Action>
        {walletMode === mode && (
          <section
            ref={walletPanel}
            tabIndex={-1}
            className="account-wallet"
            aria-label={mode === "link" ? "Link wallet" : "Wallet sign in"}
          >
            <Suspense fallback={<p role="status">Loading wallet chooser…</p>}>
              <Wallet
                key={mode}
                accountMode={mode}
                afterSignIn={mode === "signin" ? next || "#me" : "#account"}
              />
            </Suspense>
          </section>
        )}
      </>
    );
  }
  const signInMethods = (
    <section className="account-methods" aria-labelledby="account-return-title">
      <h2 id="account-return-title">
        {guest ? "Already joined?" : "Sign in to another account"}
      </h2>
      <p>
        Use a method you previously saved. Signing in switches this browser to
        that account. Its offers and drafts stay separate.
      </p>
      <details>
        <summary>Sign in with a recovery key</summary>
        <div className="account-detail-body">
          <form
            onSubmit={(event) => {
              event.preventDefault();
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
              <span>Switch this browser to the recovered account.</span>
            </label>
            <Action
              primary
              type="submit"
              disabled={
                !!busy || !switchAccount || restore.trim().length !== 64
              }
            >
              {busy === "restore" ? "Signing in…" : "Sign in with recovery key"}
            </Action>
          </form>
        </div>
      </details>
      <details
        onToggle={(event) => {
          if (!event.currentTarget.open && walletMode === "signin")
            setWalletMode(null);
        }}
      >
        <summary>Sign in with a linked wallet</summary>
        <div className="account-detail-body">
          <p>
            Choose the wallet you linked to your account. You’ll sign a login
            message on CKB testnet. This authorizes no payment.
          </p>
          {walletChooser("signin")}
        </div>
      </details>
    </section>
  );
  const methods = account && (
    <div className="account-methods" aria-label="Account recovery and sessions">
      <details>
        <summary>
          {account.recoveryReady
            ? "Replace your recovery key"
            : "Save a recovery key"}
        </summary>
        <div className="account-detail-body">
          <p>
            Anyone with this key can access your account and its paired testnet
            node. Keep it in a password manager.
          </p>
          {key ? (
            <>
              <label className="account-field">
                New recovery key
                <textarea rows={3} readOnly value={key} spellCheck={false} />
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
                  {account.recoveryReady && "The old key will stop working."}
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
                <Action
                  disabled={!!busy}
                  onClick={() => {
                    setKey("");
                    setSaved(false);
                  }}
                >
                  Cancel
                </Action>
              </div>
            </>
          ) : (
            <Action disabled={!!busy} onClick={generate}>
              {account.recoveryReady
                ? "Generate replacement key"
                : "Generate recovery key"}
            </Action>
          )}
        </div>
      </details>
      <details
        onToggle={(event) => {
          if (!event.currentTarget.open && walletMode === "link")
            setWalletMode(null);
        }}
      >
        <summary>
          {account.wallet
            ? "Manage your linked wallet"
            : "Link a signing wallet"}
        </summary>
        <div className="account-detail-body">
          {account.wallet ? (
            <>
              <p>
                Your linked wallet can sign you in from another browser. To
                replace it, remove it with your saved recovery key. This also
                signs out other browsers.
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
              {!account.recoveryReady && <p>Save a recovery key first.</p>}
            </>
          ) : (
            <>
              <p>
                JoyID, UTXO Global or another supported wallet can sign a login
                message. Linking is optional and separate from paying through
                Fiber.
              </p>
              {walletChooser("link")}
            </>
          )}
        </div>
      </details>
      <details>
        <summary>Manage browser sessions</summary>
        <div className="account-detail-body">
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
          <Action
            disabled={!!busy || account.sessions < 2}
            onClick={() => void act("revoke", () => api("account/revoke", {}))}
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
              {canReturn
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
      </details>
    </div>
  );

  return (
    <AppShell>
      <main className="app-page account-page">
        <a className="app-back" href={next || "#me"}>
          {next.includes("new-if")
            ? "Back to my offer"
            : next.startsWith("#rooms")
              ? "Back to trade rooms"
              : next && !next.startsWith("#me")
                ? "Back to previous page"
                : "Back to my trades"}
        </a>
        <div className="app-heading">
          <div>
            <h1>{guest ? "Join or sign in" : "Your account"}</h1>
            {account && (
              <p>
                {guest
                  ? "Join to post offers and approve trades. Anyone can try the laptop example."
                  : "This browser can post offers and approve trades. Save a way back to use your account on another device."}
              </p>
            )}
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
        {account && (
          <div className="account-access">
            {guest && (
              <section className="account-invitation">
                <h2>Have an invitation?</h2>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void act(
                      "join",
                      () =>
                        api("participants/claim", { code: invitation.trim() }),
                      true,
                    );
                  }}
                >
                  <label className="account-field">
                    Invitation code
                    <input
                      type="password"
                      required
                      autoComplete="off"
                      maxLength={64}
                      spellCheck={false}
                      value={invitation}
                      onChange={(e) => setInvitation(e.target.value)}
                      disabled={!!busy}
                    />
                  </label>
                  <Action
                    type="submit"
                    primary
                    disabled={!!busy || !invitation.trim()}
                  >
                    {busy === "join" ? "Joining…" : "Join with invitation"}
                  </Action>
                </form>
              </section>
            )}
            {guest && signInMethods}
            {guest ? (
              <details className="account-guest-settings">
                <summary>Manage this guest browser</summary>
                {methods}
              </details>
            ) : (
              <>
                <section className="account-manage">
                  <h2>Access from another device</h2>
                  <p>
                    {canReturn
                      ? "A recovery method is saved for this account."
                      : "Choose a recovery key or a signing wallet. Your trade drafts stay on this device."}
                  </p>
                  {methods}
                </section>
                {signInMethods}
              </>
            )}
          </div>
        )}
        <PageFooter />
      </main>
    </AppShell>
  );
}
