# Keep access to your exchange

Open **Account** or **Join or sign in** at `/#account`. Guests can try the examples and draft an offer. Posting in the hosted release requires an invitation. If you claim one from an unfinished offer, the app brings you back to that step. To return to that account in another browser, save a recovery key or link a signing wallet.

## Recovery key

Generate a key, copy it into a password manager, confirm that you saved it, then activate it. The key appears only while you are saving it; the server stores its SHA-256 digest. The key grants access to the account and any historically paired rehearsal wallet. The in-app payment wallet is prepared automatically and has separate browser-local state. Older payment wallets retain their passphrase. An account recovery key does not restore payment keys or channel state. Treat the account key as a password. Never include it in screenshots, URLs, logs or source control.

In another browser open Account access, enter the saved key and explicitly switch accounts. Published IFs, approvals, provider records and node pairing belong to the recovered account. Accounts are never merged. Unpublished drafts are stored only on the device, scoped by account. The first upgraded browser session adopts its existing cookie identity and local drafts without changing published records.

A replacement key invalidates the old key. Saving is versioned and retry-safe: retry the same key after a lost reply; refresh if another tab changed access. Recovery does not silently log out other devices. Use **Sign out other browsers** when needed.

## Wallet sign in

Link a supported signing wallet from Account access while you still have access to your original account. The message explicitly says **account wallet link**, includes origin, testnet, nonce and five-minute expiry, and does not authorize payment. Connecting a wallet or signing the separate ownership proof in Wallets does not link an account.

On another device open **Sign in with a linked wallet → Choose a wallet** and sign its account message. An unlinked wallet cannot recover existing IFs. One wallet can be linked to one account; one account has one linked wallet. To replace a lost or compromised wallet, recover with your saved key, open **Replace or remove this wallet**, enter that key and remove the old wallet. Removal also signs out other browsers. Then link the replacement.

Actual JoyID passkey/installed-extension prompts still require owner-controlled testing. Regression tests use real signatures from ephemeral unfunded CKB keys; those tests do not prove every wallet adapter.

## Sessions and recovery limits

Sessions last 30 days and are revocable on the server. Signing out retains published records. A revoked or expired cookie cannot reclaim its old account; the app asks you to explicitly start a new session and sign back in. Stale tabs cannot submit commands under a newly switched account. Pending wallet verification is rejected if its session ends.

Five failed signatures exhaust a challenge. Account wallet challenges and recovery attempts are bounded per account/hour. Local mode stays on loopback. [Hosted mode](HOSTING.md) requires canonical HTTPS, secure sessions and an operator invitation for business mutations; its global session/write/read budgets protect the single-instance demo. It is not an internet-scale authentication service. Do not expose local mode through a tunnel. Recovery keys are bearer credentials, not multi-factor authentication. Lost browser access plus lost recovery key and linked wallet means the app cannot recover the account for you.

The existing database contains account ownership, recovery digests, pairing bindings and payment secrets. Back it up together with private Fiber node stores. Signing in is free. Moving personal funds requires separate authorization inside the payment wallet.

Implementation: [accounts](../src/server/accounts.ts), [account regressions](../tests/accounts.test.ts), [screen study](design/studies/account-access.md). [Wallet boundary](WALLETS.md).

## Hosted participant access

Guests can browse. An invited person can choose **Join with invitation** at Account or from a publishing step, then save a recovery method. A returning person uses the direct Sign in jump. Admission belongs to the recovered account, not a browser cookie; an invitation cannot be claimed by a second account. Revoking participation prevents business mutations even after recovery. [Operator issuance and revocation](HOSTING.md#participant-access-and-recovery).
