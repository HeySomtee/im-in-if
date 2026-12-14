# Wallet access — December 13

Audience: an admitted participant who wants to connect UTXO Global, see their balance and pay for a Fit.
Primary action: connect once, then open or fund the automatically prepared in-app wallet.
Remembered event: a refreshed page keeps the same account, external wallet connection and local payment identity.

The owner's before-state screenshot exposed a long wallet explanation, full address and repeated setup controls. The revised header keeps balance, shortened address and copy together. A phone keeps the same information in Wallets. Recovery and network diagnostics remain secondary.

New accounts receive an unfunded browser-local identity automatically. Opening In-app wallet starts it without a creation form. Password-protected existing wallets retain their original unlock flow. The browser stores an encrypted identity and nonextractable wrapping key; it is not a passkey, server-held wallet or cross-device recovery. Payment/channel funding still requires reviewed approval.

## Rendered evidence

The balances in these captures are a deliberately injected UTXO-provider test fixture. The actual browser Fiber wallet was newly generated and unfunded.

- [Desktop header](wallet-access-evidence/connected-wallet-desktop-20261213-190243-9868b8.png)
- [Phone menu](wallet-access-evidence/connected-wallet-phone-20261213-190244-fd28b5.png)
- [Automatic wallet](wallet-access-evidence/automatic-in-app-wallet-phone-20261213-190306-dbb6c3.png)

Local Edge checks at 1366, 1024, 768, 390 and 320px found no document overflow. Refresh retained the app actor and restored the connector without a second connect call. Full-address copying, account changes, wrong-network clearing and explicit-disconnect persistence passed.

Actual IndexedDB/WebCrypto checks covered eight simultaneous creation attempts, unchanged legacy encrypted records, legacy wrong-password rejection, account-bound encryption, nonextractable wrapping key and encrypted deposit-key recovery with correct/wrong passwords. The automatically prepared deposit address exactly matched the real Fiber node's funding address, including after reload. Backup download and withdrawal entry controls were exercised without a transfer.

Reproduce against an isolated local dev server with [check-wallet-ui.mjs](../../../scripts/check-wallet-ui.mjs), setting IF_PLAYWRIGHT_MODULE to an installed Playwright module if needed. Bulk captures and local databases stay ignored. Installed-extension prompts and funded customer payout/swap remain owner-test evidence; these checks sent zero payments.

An independent source/screenshot review passed the final desktop, phone dropdown and automatic-wallet screens. Its two remaining guide-label corrections were applied.

Final checks: npm run check passed all 123 tests, type checking, docs validation and production build. npm run docs:smoke passed isolated startup. The committed browser check also passed keyboard opening/Escape/copy and the complete no-spend wallet regression.
