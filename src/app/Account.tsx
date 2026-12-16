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
type Section = "recovery" | "wallet" | "browsers" | "access";
type Confirmation = "recovery" | "unlink" | "signout" | "revoke" | null;
function SettingIcon({ kind }: { kind: Section }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      {kind === "recovery" ? (
        <>
          <path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z" />
          <path d="m8 12 3 3 5-6" />
        </>
      ) : kind === "wallet" ? (
        <>
          <rect x="3" y="5" width="18" height="15" rx="2" />
          <path d="M3 9h18m-5 4h5v4h-5Z" />
        </>
      ) : kind === "browsers" ? (
        <>
          <rect x="3" y="4" width="18" height="13" rx="2" />
          <path d="M8 21h8m-4-4v4" />
        </>
      ) : (
        <>
          <circle cx="9" cy="8" r="3" />
          <path d="M3 21v-3a6 6 0 0 1 10-4m2-3 4 4-4 4m-3-4h9" />
        </>
      )}
    </svg>
  );
}

export function Account({ next = "" }: { next?: string }) {
  const state = useRemote<
    AccountSnapshot & { participation: ParticipantStatus }
  >("account");
  const account = state.data;
  const guest = !!(
    account?.participation.required && !account.participation.admitted
  );
  const canReturn = !!(account?.recoveryReady || account?.wallet);
  const [section, setSection] = useState<Section>("recovery");
  const [dialog, setDialog] = useState<Confirmation>(null);
  const [key, setKey] = useState(""),
    [saved, setSaved] = useState(false);
  const [invitation, setInvitation] = useState(""),
    [restore, setRestore] = useState("");
  const [switchAccount, setSwitchAccount] = useState(false),
    [signout, setSignout] = useState(false),
    [removeKey, setRemoveKey] = useState("");
  const [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [copyNotice, setCopyNotice] = useState("");
  const [walletMode, setWalletMode] = useState<"link" | "signin" | null>(null);
  const modal = useRef<HTMLDialogElement>(null),
    modalHeading = useRef<HTMLHeadingElement>(null),
    keyField = useRef<HTMLTextAreaElement>(null),
    walletPanel = useRef<HTMLElement>(null);
  const initialized = useRef(false);
  useEffect(() => {
    if (account && !initialized.current) {
      initialized.current = true;
      if (guest) setSection("access");
    }
  }, [account, guest]);
  useEffect(() => {
    if (dialog) {
      modal.current?.showModal();
      modalHeading.current?.focus();
    } else modal.current?.close();
  }, [dialog]);
  useEffect(() => {
    if (walletMode) walletPanel.current?.focus();
  }, [walletMode]);
  function closeDialog() {
    if (busy) return;
    setDialog(null);
    setKey("");
    setSaved(false);
    setSignout(false);
    setRemoveKey("");
    setCopyNotice("");
    setError("");
  }
  function openSection(value: Section) {
    setSection(value);
    setWalletMode(null);
    setError("");
    setNotice("");
  }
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
      setDialog(null);
      setKey("");
      setSaved(false);
      setRemoveKey("");
      setCopyNotice("");
      state.refresh();
      setNotice(
        name === "recovery"
          ? "Recovery key activated. Keep your private copy."
          : name === "unlink"
            ? "Wallet sign-in removed. Other browsers have been signed out."
            : "Other browsers have been signed out. This browser stays connected.",
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy("");
    }
  }
  function generate() {
    setKey(
      [...crypto.getRandomValues(new Uint8Array(32))]
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join(""),
    );
    setSaved(false);
    setCopyNotice("");
    setError("");
    setDialog("recovery");
  }
  async function copyKey() {
    try {
      await navigator.clipboard.writeText(key);
      setCopyNotice("Copied. Save it privately before activating.");
    } catch {
      keyField.current?.select();
      setCopyNotice(
        "Copy is unavailable here. Select and copy the full key above.",
      );
    }
  }
  const walletChooser = (mode: "link" | "signin") => (
    <>
      <Action
        primary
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
  const signInMethods = (
    <div className="account-return-methods">
      <details>
        <summary>Sign in with a recovery key</summary>
        <form
          className="account-detail-body"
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
              required
              value={restore}
              maxLength={64}
              spellCheck={false}
              disabled={!!busy}
              onChange={(event) => setRestore(event.target.value)}
            />
          </label>
          <label className="account-check">
            <input
              type="checkbox"
              checked={switchAccount}
              disabled={!!busy}
              onChange={(event) => setSwitchAccount(event.target.checked)}
            />
            <span>Switch this browser to the recovered account.</span>
          </label>
          <Action
            primary
            type="submit"
            disabled={!!busy || !switchAccount || restore.trim().length !== 64}
          >
            {busy === "restore" ? "Signing in…" : "Sign in with recovery key"}
          </Action>
        </form>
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
            Use the wallet you linked before. Its login signature does not
            authorize a payment.
          </p>
          {walletChooser("signin")}
        </div>
      </details>
    </div>
  );
  const navItems: { id: Section; label: string; description: string }[] = [
    {
      id: "recovery",
      label: "Recovery",
      description: account?.recoveryReady ? "Key saved" : "Protect your access",
    },
    {
      id: "wallet",
      label: "Wallet sign-in",
      description: account?.wallet ? "Wallet linked" : "Optional login method",
    },
    {
      id: "browsers",
      label: "Browsers",
      description: `${account?.sessions ?? "—"} active`,
    },
    {
      id: "access",
      label: guest ? "Join or sign in" : "Switch account",
      description: guest ? "Invitation or saved access" : "Use another account",
    },
  ];
  return (
    <AppShell>
      <main className="app-page account-page account-redesign">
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
            <h1>{guest ? "Your access to I’m In If" : "Account settings"}</h1>
            <p>
              {guest
                ? "Join with an invitation, or return to an account you already use."
                : "Keep your trades yours. Manage how you return and where you’re signed in."}
            </p>
          </div>
          <span className="account-access-badge">
            {guest ? "Guest browser" : "Participant access"}
          </span>
        </div>
        {state.error && (
          <ErrorNotice message={state.error} retry={state.refresh} />
        )}
        {!dialog && error && <ErrorNotice message={error} />}
        {notice && (
          <div className="account-notice" role="status">
            <span>{notice}</span>
            <button
              type="button"
              aria-label="Dismiss confirmation"
              onClick={() => setNotice("")}
            >
              Dismiss
            </button>
          </div>
        )}
        {!account && !state.error && (
          <div className="account-loading" role="status">
            Checking account access…
          </div>
        )}
        {account && (
          <div className="account-layout">
            <nav
              className="account-section-nav"
              aria-label="Account settings sections"
            >
              {navItems.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  aria-pressed={section === item.id}
                  onClick={() => openSection(item.id)}
                  disabled={!!busy}
                >
                  <SettingIcon kind={item.id} />
                  <span>
                    <strong>{item.label}</strong>
                    <small>{item.description}</small>
                  </span>
                  <svg
                    className="account-nav-chevron"
                    width="14"
                    height="14"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path d="m6 3 5 5-5 5" />
                  </svg>
                </button>
              ))}
            </nav>
            <section
              className="account-settings-panel"
              aria-labelledby="account-section-title"
            >
              {section === "recovery" && (
                <>
                  <div className="account-panel-heading">
                    <div className="account-section-symbol">
                      <SettingIcon kind="recovery" />
                    </div>
                    <div>
                      <h2 id="account-section-title">Keep a way back.</h2>
                      <p>
                        Recover this account’s offers and approvals on another
                        device.
                      </p>
                    </div>
                  </div>
                  <div className="account-setting-row">
                    <div>
                      <h3>Recovery key</h3>
                      <p>
                        {account.recoveryReady
                          ? "Your account has an active recovery key. Its value is never shown again."
                          : "No recovery key is active. Save one before leaving this browser."}
                      </p>
                    </div>
                    <span
                      className={`account-setting-state${account.recoveryReady ? " is-ready" : ""}`}
                    >
                      {account.recoveryReady ? "Saved" : "Not set"}
                    </span>
                  </div>
                  <div className="account-actions">
                    <Action primary disabled={!!busy} onClick={generate}>
                      {account.recoveryReady
                        ? "Replace recovery key"
                        : "Generate recovery key"}
                    </Action>
                  </div>
                  <div className="account-guidance">
                    <h3>Your wallet needs its own backup.</h3>
                    <p>
                      An account recovery key does not restore a browser-local
                      payment wallet or its channel state. Keep the wallet’s
                      separate backup before changing device.
                    </p>
                    <a className="ui-action" href="/wallet">
                      Open payment wallet
                    </a>
                  </div>
                  <p className="account-local-note">
                    Unpublished trade drafts stay on this device. Published
                    offers follow your account.
                  </p>
                </>
              )}
              {section === "wallet" && (
                <>
                  <div className="account-panel-heading">
                    <div className="account-section-symbol">
                      <SettingIcon kind="wallet" />
                    </div>
                    <div>
                      <h2 id="account-section-title">
                        Sign in with your wallet.
                      </h2>
                      <p>
                        Link a signing wallet as another way to return to this
                        account.
                      </p>
                    </div>
                  </div>
                  <div className="account-setting-row">
                    <div>
                      <h3>
                        {account.wallet ? "Wallet linked" : "No wallet linked"}
                      </h3>
                      <p>
                        {account.wallet
                          ? `Linked ${new Date(account.wallet.linkedAt).toLocaleDateString()}. You can use it to sign in on another browser.`
                          : "Choose JoyID, UTXO Global or another supported signing wallet."}
                      </p>
                    </div>
                    <span
                      className={`account-setting-state${account.wallet ? " is-ready" : ""}`}
                    >
                      {account.wallet ? "Ready" : "Optional"}
                    </span>
                  </div>
                  {account.wallet ? (
                    <>
                      <Action
                        danger
                        disabled={!!busy || !account.recoveryReady}
                        onClick={() => {
                          setError("");
                          setDialog("unlink");
                        }}
                      >
                        Remove linked wallet
                      </Action>
                      {!account.recoveryReady && (
                        <p className="account-local-note">
                          Save a recovery key before removing your wallet
                          sign-in.
                        </p>
                      )}
                    </>
                  ) : (
                    walletChooser("link")
                  )}
                  <div className="account-guidance">
                    <h3>Account access, with no payment.</h3>
                    <p>
                      A login signature proves which wallet you control. Funding
                      your payment wallet and approving a Fiber payment are
                      separate actions.
                    </p>
                  </div>
                </>
              )}
              {section === "browsers" && (
                <>
                  <div className="account-panel-heading">
                    <div className="account-section-symbol">
                      <SettingIcon kind="browsers" />
                    </div>
                    <div>
                      <h2 id="account-section-title">
                        Choose where you stay signed in.
                      </h2>
                      <p>
                        Manage sessions without changing your published offers.
                      </p>
                    </div>
                  </div>
                  <dl className="account-status">
                    <div>
                      <dt>This browser</dt>
                      <dd>Signed in</dd>
                    </div>
                    <div>
                      <dt>Session expires</dt>
                      <dd>
                        {new Date(account.expiresAt).toLocaleDateString()}
                      </dd>
                    </div>
                    <div>
                      <dt>Active browsers</dt>
                      <dd>{account.sessions}</dd>
                    </div>
                    <div>
                      <dt>Way back</dt>
                      <dd>{canReturn ? "Recovery method saved" : "Not set"}</dd>
                    </div>
                  </dl>
                  <div className="account-session-actions">
                    <div>
                      <h3>Other browsers</h3>
                      <p>Keep this session and revoke the others.</p>
                      <Action
                        danger
                        disabled={!!busy || account.sessions < 2}
                        onClick={() => {
                          setError("");
                          setDialog("revoke");
                        }}
                      >
                        Sign out other browsers
                      </Action>
                    </div>
                    <div>
                      <h3>This browser</h3>
                      <p>
                        {canReturn
                          ? "You’ll need your saved key or linked wallet to return."
                          : "Save a recovery method first, or this account may be lost."}
                      </p>
                      {!canReturn && (
                        <Action primary onClick={() => openSection("recovery")}>
                          Set up recovery
                        </Action>
                      )}
                      <Action
                        danger={!canReturn}
                        disabled={!!busy}
                        onClick={() => {
                          setError("");
                          setSignout(false);
                          setDialog("signout");
                        }}
                      >
                        Sign out this browser
                      </Action>
                    </div>
                  </div>
                </>
              )}
              {section === "access" && (
                <>
                  <div className="account-panel-heading">
                    <div className="account-section-symbol">
                      <SettingIcon kind="access" />
                    </div>
                    <div>
                      <h2 id="account-section-title">
                        {guest
                          ? "Join or pick up where you left off."
                          : "Return to another account."}
                      </h2>
                      <p>
                        {guest
                          ? "An invitation admits a new participant. Saved access returns you to an existing account."
                          : "Signing in switches this browser. Each account keeps its own offers and drafts."}
                      </p>
                    </div>
                  </div>
                  {guest && (
                    <form
                      className="account-invitation"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void act(
                          "join",
                          () =>
                            api("participants/claim", {
                              code: invitation.trim(),
                            }),
                          true,
                        );
                      }}
                    >
                      <h3>Have an invitation?</h3>
                      <label className="account-field">
                        Invitation code
                        <input
                          type="password"
                          required
                          autoComplete="off"
                          maxLength={64}
                          spellCheck={false}
                          value={invitation}
                          disabled={!!busy}
                          onChange={(event) =>
                            setInvitation(event.target.value)
                          }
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
                  )}
                  {!guest && !canReturn && (
                    <div className="account-guidance">
                      <h3>Protect this account before switching.</h3>
                      <p>No recovery method is saved for this account yet.</p>
                      <Action onClick={() => openSection("recovery")}>
                        Set up recovery
                      </Action>
                    </div>
                  )}
                  {signInMethods}
                </>
              )}
            </section>
          </div>
        )}
        <PageFooter />
        <dialog
          ref={modal}
          className="account-dialog"
          aria-labelledby="account-dialog-title"
          onCancel={(event) => {
            event.preventDefault();
            closeDialog();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeDialog();
          }}
        >
          <div className="account-dialog-heading">
            <h2 id="account-dialog-title" tabIndex={-1} ref={modalHeading}>
              {dialog === "recovery"
                ? "Save your recovery key"
                : dialog === "unlink"
                  ? "Remove wallet sign-in?"
                  : dialog === "revoke"
                    ? "Sign out other browsers?"
                    : "Sign out this browser?"}
            </h2>
            <button
              type="button"
              className="account-dialog-close"
              aria-label="Close confirmation"
              disabled={!!busy}
              onClick={closeDialog}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path d="m5 5 10 10M15 5 5 15" />
              </svg>
            </button>
          </div>
          {dialog === "recovery" && account && (
            <>
              <p>
                Keep the full key in a private password manager. Anyone with it
                can access your account. It will not be shown after activation.
              </p>
              <div className="account-field">
                <label htmlFor="account-new-recovery-key">
                  New recovery key
                </label>
                <textarea
                  id="account-new-recovery-key"
                  ref={keyField}
                  rows={3}
                  readOnly
                  value={key}
                  autoComplete="off"
                  spellCheck={false}
                />
              </div>
              <Action disabled={!!busy} onClick={() => void copyKey()}>
                Copy recovery key
              </Action>
              {copyNotice && (
                <p className="account-copy-notice" role="status">
                  {copyNotice}
                </p>
              )}
              <label className="account-check">
                <input
                  type="checkbox"
                  checked={saved}
                  disabled={!!busy}
                  onChange={(event) => setSaved(event.target.checked)}
                />
                <span>
                  I saved this key privately.
                  {account.recoveryReady &&
                    " Activating it will replace my old key."}
                </span>
              </label>
              {error && <ErrorNotice message={error} />}
              <div className="account-dialog-actions">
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
                  {busy === "recovery" ? "Activating…" : "Activate saved key"}
                </Action>
                <Action disabled={!!busy} onClick={closeDialog}>
                  Cancel
                </Action>
              </div>
            </>
          )}
          {dialog === "unlink" && (
            <>
              <p>
                Your saved recovery key will still work. Removing this wallet
                also signs out other browsers.
              </p>
              <label className="account-field">
                Saved recovery key
                <input
                  type="password"
                  autoComplete="off"
                  value={removeKey}
                  maxLength={64}
                  disabled={!!busy}
                  onChange={(event) => setRemoveKey(event.target.value)}
                />
              </label>
              {error && <ErrorNotice message={error} />}
              <div className="account-dialog-actions">
                <Action
                  danger
                  disabled={!!busy || removeKey.trim().length !== 64}
                  onClick={() =>
                    void act("unlink", () =>
                      api("account/wallet/remove", {
                        key: removeKey,
                        confirm: true,
                      }),
                    )
                  }
                >
                  {busy === "unlink" ? "Removing…" : "Remove linked wallet"}
                </Action>
                <Action disabled={!!busy} onClick={closeDialog}>
                  Cancel
                </Action>
              </div>
            </>
          )}
          {dialog === "revoke" && (
            <>
              <p>
                This browser stays signed in. Every other browser will need a
                saved recovery method to return.
              </p>
              {error && <ErrorNotice message={error} />}
              <div className="account-dialog-actions">
                <Action
                  danger
                  disabled={!!busy}
                  onClick={() =>
                    void act("revoke", () => api("account/revoke", {}))
                  }
                >
                  {busy === "revoke"
                    ? "Signing out…"
                    : "Sign out other browsers"}
                </Action>
                <Action disabled={!!busy} onClick={closeDialog}>
                  Cancel
                </Action>
              </div>
            </>
          )}
          {dialog === "signout" && (
            <>
              <p>
                {canReturn
                  ? "Your offers stay with this account. Use your saved recovery key or linked wallet to sign back in."
                  : "This account has no saved recovery method. Signing out could permanently remove your access to its offers and approvals."}
              </p>
              <p>
                Keep your payment wallet’s separate backup before clearing
                browser storage.
              </p>
              <label className="account-check">
                <input
                  type="checkbox"
                  checked={signout}
                  disabled={!!busy}
                  onChange={(event) => setSignout(event.target.checked)}
                />
                <span>
                  {canReturn
                    ? "I have a way to sign back in."
                    : "I understand I may lose access to this account."}
                </span>
              </label>
              {error && <ErrorNotice message={error} />}
              <div className="account-dialog-actions">
                <Action
                  danger={!canReturn}
                  primary={canReturn}
                  disabled={!!busy || !signout}
                  onClick={() =>
                    void act(
                      "signout",
                      () => api("account/signout", { confirm: true }),
                      true,
                    )
                  }
                >
                  {busy === "signout"
                    ? "Signing out…"
                    : "Sign out this browser"}
                </Action>
                <Action disabled={!!busy} onClick={closeDialog}>
                  Stay signed in
                </Action>
              </div>
            </>
          )}
        </dialog>
      </main>
    </AppShell>
  );
}
