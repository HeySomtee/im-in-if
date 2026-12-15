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

Open **In-app wallet → Payment history** to see verified Fit payouts, collected success fees and completed currency-order transfers. Each row shows the amount, counterparty and local verification time. Select a row to reopen its agreement or order. **View on-chain transactions** opens the testnet explorer for deposits and withdrawals at this wallet’s address.

At the top of the desktop app, **Connect wallet** opens the chooser. On a phone, use **Wallets**. Select **UTXO Global Wallet**, **JoyID**, or another available adapter. The connected desktop header shows on-chain balance, shortened address and copy control; phone users see them inside Wallets. The address control opens wallet actions.

The chooser remembers only provider and signer names. Refresh checks existing permission without requesting a connection or signature. A revoked, locked or absent provider is not shown as connected. **Disconnect wallet** clears the preference. Account sign-in remains a signed-message flow; its HTTP-only session cookie survives refresh.

## Fund a personal payment wallet

Use separate browser profiles for buyer and seller. Each admitted account automatically gets an unfunded in-app identity in that profile. **Wallets → In-app wallet** opens it; on desktop, open the menu through **Connect wallet** or your shortened address. There is no new-wallet form. Existing passphrase-protected wallets keep their keys and unlock form.

1. **On-chain balances** shows the funds held by this in-app address in each configured currency. **Refresh balances** checks for a confirmed deposit. To fund from UTXO Global or JoyID, use **Add funds → Funding wallet**, enter the asset and amount, then **Review transfer → Sign in my wallet**. For faucets, choose **Receive on-chain → Copy my address** and **Get test CKB** or **Get test cWBTC**. Paste the copied address on the faucet page. [CKB faucet](https://faucet.nervos.org/) · [Test cWBTC faucet](https://faucet-cwbtc.ckb.dev/)
2. Under **Fiber channels**, select the currency. Ready capacity appears as **Can send** and **Can receive**. To open a channel, choose **Open a payment channel**, check the currency and your return address, then review the funding. To send cWBTC, choose **Fund my side to send** and enter your token amount. To receive cWBTC, choose **Receive only → Review channel funding → Confirm receive-only channel**. This contributes zero tokens locally and locks CKB for the cell reserve, with an on-chain fee. The peer must supply the tokens on its side. For a standard test cWBTC channel, Fiber suggests starting with 500 test CKB on-chain to cover reserve, change and fees. [Fiber’s cWBTC guide](https://www.fiber.world/docs/build/cwbtc-payment)
3. Choose **Review channel request** (or **Manage channels**), expand the matching asset’s pending row and choose **Copy channel request**. Give those public details and the required incoming amount to the [pilot operator](HOSTING.md#provide-receiving-liquidity-for-a-participant). Leave the wallet running during opening. Once ready, compare the usable amounts in each direction. [Walk through one CKB to cWBTC exchange](E2E_GUIDE.md#5-exchange-ckb-for-test-cwbtc)
   After a disconnection, reopen the wallet in the same browser. **Connect testnet peer** retries the connection. In **Review channel request**, choose **Check with peer** on the opening row. **Stalled request** means this wallet has an unsigned outgoing request and the connected peer found no matching channel. **Clear stalled request** checks again before removing it. You then review funding for a replacement. If funding has advanced, **Copy channel request** includes the wallet’s funding stage and any funding outpoint for the operator.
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

## Set capacity for an order

Open the order in your payment wallet. **Existing channel balances** shows how much the wallet’s largest ready channel for each asset can send or receive. It includes channels to other peers. Fiber checks whether the exact signed invoice has a zero-fee route before sending. A two-hop route can work even with no direct channel to escrow.

If Fiber cannot route the deposit, **Direct channel setup** offers a separately approved way to supply capacity for that leg. Check **Your funds**, **Peer provides**, **Your CKB reserve** and **Network fee** before choosing **Approve channel setup**. You can also retry the original order on existing channels. If a payout or refund needs more incoming capacity, the receiving invoice can still be issued while you arrange it. A standalone target uses **Wallets → Set capacity target → Currency → Direction → Desired capacity → Check required capacity → Approve channel setup**. For a paid ticket, use **Set up outgoing capacity** as payer or **Arrange incoming capacity** as recipient.

Keep the original wallet open while Fiber negotiates and signs the funding transaction. A 10 CKB payment needs one route that can carry 10 CKB. If the largest existing channel carries 6 CKB, the review shows 6 CKB available and 10 CKB in the new channel, plus the CKB reserve and network fee limit. For several payments, the app first assigns whole payments to existing channels. The new channel covers the rest. An aggregate capacity target in the wallet still uses just the difference from the target.

A pending request contributes no usable balance. The peer must accept it and supply the requested incoming currency within its budget. Open **Channel request details** for the public ID. If both peers lose a negotiated channel before it opens, give the operator this ID and keep the original request. An absent channel listing cannot prove a funding transaction was never signed or broadcast.

To return, unlock the same browser wallet and reopen the original order or wallet capacity target. A saved request uses the same limits. If networking stopped during negotiation and the original unsigned transaction cannot be recovered, keep the channel record and give the operator the request ID before initiating another. Deposit-key recovery and ordinary channel closing continue to use the wallet instructions above. The isolated test suite covers amounts, version changes, duplicate approvals, operator limits and uncertain outcomes. [Capacity checks](../tests/capacity-provisioning.test.ts)

## Approve a currency order

Open the order in the wallet belonging to that participant. The customer checks **You pay** and **Minimum you receive** for a market order, or **You receive** for a fixed order. **Approve and hold** includes the exact amount in its label. The provider can **Accept and hold** their exact outgoing amount once the customer’s hold is verified and the terms qualify. Each person reviews the fee, funding deadline and any additional channel funding before approving.

Use **Check exchange status** for a receipt update. Reopening the original wallet can resume its approved hold. If the browser lost its local authorization, **Continue approved order** restores those terms on the original wallet. After both payouts arrive, **Order details and receipts** shows each transfer and the earned fee as an escrow accounting credit. During recovery, use **Receive my payout** or **Receive my refund** if the original receiving invoice needs replacing. A cancellation may show **Releasing the holds** or **Returning collected funds** until Fiber confirms the outcome. [Held order contract](PROVIDER_IFS.md)

## Dependencies

The initial connector package brought an unused P2P stack; the app instead uses the smaller adapter/controller package. `ws` is pinned through an override to 8.23.0 to remove its reported high-severity advisory. Remaining low-severity `elliptic` advisories are transitive through JoyID/CKB utilities; no patched upstream replacement is currently selected. Do not run a forced major-version downgrade to silence the audit. Review upstream releases before public/mainnet deployment.

References checked 8 December 2026: [Nervos supported connector wallets](https://docs.nervos.org/docs/integrate-wallets/ccc-wallet), [CCC packages](https://docs.ckbccc.com/en/docs/packages), [JoyID adapter](https://docs.ckbccc.com/en/docs/packages/wallet-integrations/joy-id), [message verification](https://docs.ckbccc.com/en/docs/guides/sign-message).
