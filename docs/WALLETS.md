# CKB wallets

The app has a lazy-loaded native wallet chooser backed by `@ckb-ccc/ccc` 1.3.8 and server verification using `@ckb-ccc/shell` 1.4.0. It uses shared Action controls and the existing wallet popover rather than importing a second UI theme. CCC loads for discovery, connection restoration or deposit-address preparation. The Fiber node starts only on the payment-wallet page.

| Wallet | Integration | Verification here |
| --- | --- | --- |
| JoyID | CCC passkey adapter; CKB and supported alternate signer choices | Picker rendered; real passkey approval requires the owner's wallet |
| UTXO Global | CCC native CKB/BTC adapters; installation entry when absent | Picker rendered; extension signing still needs an installed wallet |
| REI | Native CKB adapter discovered when installed | Adapter included; real extension untested |
| OKX / UniSat / Xverse | CCC supported signer adapters | Availability depends on installed providers; real signing untested |
| MetaMask / compatible EVM wallets | EIP-6963 discovery and CKB address derivation | Adapter included; real wallet untested |

These are supported adapter integrations, not claims that every wallet has been exercised end to end. There is no Neuron/Ledger connector in this build. The chooser exposes available signers and installation paths truthfully.

## What connecting does

At the top of the desktop app, **Connect wallet** opens the chooser. On a phone, use **Wallets**. Select **UTXO Global Wallet**, **JoyID**, or another available adapter. The connected desktop header shows on-chain balance, shortened address and copy control; phone users see them inside Wallets. The address control opens wallet actions.

The chooser remembers only provider and signer names. Refresh checks existing permission without requesting a connection or signature. A revoked, locked or absent provider is not shown as connected. **Disconnect wallet** clears the preference. Account sign-in remains a signed-message flow; its HTTP-only session cookie survives refresh.

## Fund a personal payment wallet

Use separate browser profiles for buyer and seller. Each admitted account automatically gets an unfunded in-app identity in that profile. **Wallets → In-app wallet** opens it; on desktop, open the menu through **Connect wallet** or your shortened address. There is no new-wallet form. Existing passphrase-protected wallets keep their keys and unlock form.

1. In **In-app wallet**, choose **Add funds**. Select your signer under **Funding wallet**, enter the testnet asset and amount, then **Review transfer → Sign in my wallet**. Check and approve the transaction in UTXO Global or JoyID. **View transaction** opens its on-chain record. Alternatively, **Receive on-chain → Copy my address** supplies the receiving address for the [testnet faucet](https://faucet.nervos.org/).
2. After the deposit confirms, return to the in-app wallet. Open **Open a payment channel**, choose **Channel asset**, enter **Amount to commit**, check **Your CKB testnet return address**, then **Review channel funding → Commit** with the displayed amount. Leave enough CKB for cell reserves and the on-chain fee. A token channel also needs that exact token.
3. Choose **Review channel request**, then under **Requested channel** use **Copy channel request**. The pilot operator follows the [review/accept instructions](HOSTING.md#provide-receiving-liquidity-for-a-participant) and provides receiving capacity. Wait for a ready channel. Its local usable balance funds outgoing payments; the peer's usable balance provides incoming capacity.
   If a CKB request stays in negotiation, expand **Requested channel** and choose **Clear stalled request**. This checks for an unsigned request and confirms the peer has no active CKB channel for this wallet before clearing it. If it clears, review a fresh amount in the same wallet. For this pilot, use 500 test CKB and keep the wallet tab open while funding confirms.
4. Choose **Close wallet** before returning to the app; older wallets use **Lock wallet**. On an approved Fit, **Open my payment wallet** opens the same wallet with the correct trade selected. One browser profile can run one payment-wallet tab at a time.
5. After exchanging, expand a ready channel and choose **Close channel to my return address → Confirm closure to return address**. Remaining funds return cooperatively to the reviewed address after on-chain confirmation.

Funds outside a channel can be withdrawn through **Withdraw on-chain funds**. New wallets use **Continue to withdrawal**; older wallets need **Unlock deposit key**. Review the destination, asset, amount and fee before **Confirm withdrawal**. Connecting or preparing a wallet does not transfer money or open a channel.

## Local protection and recovery

The in-app wallet runs while this browser is active. See [Receive while the app is closed](#receive-while-the-app-is-closed) for a wallet that runs independently.

Automatic preparation generates two independent secp256k1 keys and encrypts them with an account-bound, nonextractable AES key in IndexedDB. This is browser-local storage, not an OS keystore or passkey. Site scripts can use the key; it does not protect against compromised same-origin code or browser access. It adds no server custody. Atomic insertion preserves the existing identity across simultaneous tabs and never replaces a legacy passphrase-encrypted record.

**Back up deposit key** downloads an encrypted recovery file. New wallets ask for a **Recovery-file password** of at least 12 characters; existing wallets use their original passphrase. Keep the file and password separately. It restores only the on-chain deposit key, not live Fiber channel state. Keep the original browser profile while channels are open. Signing into the same app account on another device does not restore its browser wallet.

For uncertain payments, reopen the original Fit and choose **Check my payment receipt**. For uncertain deposits, inspect the original transaction before funding again. [Short owner test](E2E_GUIDE.md#4-complete-a-paid-ticket-trade) · [Fiber browser node](https://www.fiber.world/docs/build/sdk/wasm-node)

## Account access

The separate [account flow](ACCOUNTS.md) uses explicit link/sign-in messages to restore the same persisted account. It reuses the CCC chooser but does not reuse ownership-proof challenges. A linked wallet may be removed with the saved recovery key; removal revokes other sessions. Signing an account message does not authorize a payment or fund a channel.

## Receive while the app is closed

Under **You receive** in the agreed trade, choose **Use an always-on Fiber wallet** if you control a testnet Fiber node or wallet that stays online independently of this device. Use **Copy description** and generate a signed SHA-256 invoice in that wallet for the exact amount and asset shown. Paste it and choose **Attach receiving invoice**. The payer can use this invoice until it expires. Keep that receiving node online with sufficient incoming channel capacity. You can close I’m In If and return to the agreement later to check the payout and confirm the handover.

**Use my in-app wallet → Receive in this browser** creates an invoice on this device. On a phone, keep the wallet tab in the foreground while the buyer pays. Switching apps or tabs can pause the wallet even if the screen stays on. Closing the wallet stops its node. Once the receipt arrives, you can return later for handover. **Change receiving wallet** is available until the invoice is released to the payer. After release, both participants use the original payment record and the existing expiry recovery flow.

For a shop or currency provider that wants to receive while the phone is away, set up one independently operated testnet Fiber wallet on an always-on computer or server. Keep its keys private and its channel database on persistent storage. Connect it to a reachable peer and arrange enough incoming capacity for each asset you accept. Reuse ready channels across sales while capacity lasts, and issue a new invoice for each agreed payout. Ordinary sellers can use the built-in wallet without setting up a server. [Fiber node setup](https://www.fiber.world/docs/quick-start/run-a-node)

## Dependencies

The initial connector package brought an unused P2P stack; the app instead uses the smaller adapter/controller package. `ws` is pinned through an override to 8.23.0 to remove its reported high-severity advisory. Remaining low-severity `elliptic` advisories are transitive through JoyID/CKB utilities; no patched upstream replacement is currently selected. Do not run a forced major-version downgrade to silence the audit. Review upstream releases before public/mainnet deployment.

References checked 8 December 2026: [Nervos supported connector wallets](https://docs.nervos.org/docs/integrate-wallets/ccc-wallet), [CCC packages](https://docs.ckbccc.com/en/docs/packages), [JoyID adapter](https://docs.ckbccc.com/en/docs/packages/wallet-integrations/joy-id), [message verification](https://docs.ckbccc.com/en/docs/guides/sign-message).
