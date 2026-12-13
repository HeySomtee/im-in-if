# CKB wallets

The app has a lazy-loaded native wallet chooser backed by `@ckb-ccc/ccc` 1.3.8 and server verification using `@ckb-ccc/shell` 1.4.0. It uses shared Action controls and the existing wallet popover rather than importing a second UI theme. The CCC bundle loads only when the user opens CKB wallet connection.

| Wallet | Integration | Verification here |
| --- | --- | --- |
| JoyID | CCC passkey adapter; CKB and supported alternate signer choices | Picker rendered; real passkey approval requires the owner's wallet |
| UTXO Global | CCC native CKB/BTC adapters; installation entry when absent | Picker rendered; extension signing still needs an installed wallet |
| REI | Native CKB adapter discovered when installed | Adapter included; real extension untested |
| OKX / UniSat / Xverse | CCC supported signer adapters | Availability depends on installed providers; real signing untested |
| MetaMask / compatible EVM wallets | EIP-6963 discovery and CKB address derivation | Adapter included; real wallet untested |

These are supported adapter integrations, not claims that every wallet has been exercised end to end. There is no Neuron/Ledger connector in this build. The chooser exposes available signers and installation paths truthfully.

## What connecting does

Connect to a CKB **testnet** account, inspect its address and balance, optionally sign an ownership challenge, or disconnect. An account change clears the active address/proof and asks for reconnection. A five-minute nonce is scoped to origin/browser, consumed once and limited to five invalid verification attempts. CKB signatures are tested using an ephemeral unfunded key; no user's keys are accessed by the app.

The server stores signed identity, scheme and verification time, not a private key or complete signature. A successful proof does not certify a client-supplied CKB address, migrate existing IFs to a new identity, authorize a payment, fund a channel or recover a browser session. For a funded exchange, open the personal payment wallet and explicitly authorize each spend there.

## Fund a personal payment wallet

Keep the buyer and seller in separate browser profiles. Sign into the intended account before opening **Wallets → My personal payment wallet**. The testnet wallet runs in its own secure tab and keeps its identity and channel state in that browser profile. Save the passphrase in a password manager. Keep the profile intact while it holds funds.

1. Choose **Create wallet** and set a wallet passphrase, or **Unlock wallet** for an existing wallet. Under **Funding and channels**, check that the app’s testnet peer is connected. If needed choose **Connect testnet peer**.
2. Open **Fund my payment wallet → Fund with a CKB wallet**. Select the configured asset and your installed testnet signer, enter the amount and choose **Review transfer**. Check the source, destination, fee and total before choosing **Sign in my wallet**. Confirm only the transaction you reviewed. **View transaction** opens its on-chain record. You can also use **Copy my address** and send the desired supported testnet asset to that address from your own wallet.
3. Once the deposit confirms, return to **Your payment wallet → Open a payment channel**. Choose **Channel asset**, enter **Amount to commit** and review **Your CKB testnet return address** (prefilled with your personal wallet address), then **Review channel funding**. Check the amount and return address before pressing **Commit** with the displayed amount. Leave enough on-chain CKB for the cell reserve and transaction fee. A token channel also needs that exact token.
4. Under **Requested channel**, choose **Copy channel request** and share it with the pilot operator. It contains the public channel reference and your Fiber node ID. Ask them to review the channel and supply the required receiving liquidity. Wait for the peer to accept and the funding transaction to confirm. [Operator instructions](HOSTING.md#provide-receiving-liquidity-for-a-participant) A ready channel shows both sides’ usable balances after reserves. The local side supplies outgoing payments and the peer side supplies incoming payments. Once funding is ready, choose **Lock wallet** before leaving this page. At checkout, use **Open my payment wallet** on the agreement to unlock this same wallet with that Fit already selected. Each browser profile runs one wallet tab at a time.
5. After the exchange, expand the ready channel and choose **Close channel to my return address**, then **Confirm closure to return address**. The remaining channel funds return cooperatively to the address supplied at opening, subject to on-chain confirmation.

For an on-chain balance outside a channel, choose **Withdraw on-chain funds → Unlock deposit key**, select the asset, enter your own testnet address and amount, then choose **Review transfer → Confirm withdrawal**.

To back up deposits, choose **Back up deposit key**, enter the wallet passphrase and select **Download encrypted deposit key**. In a fresh browser, choose **Recover on-chain funds**, load the saved file under **Encrypted deposit key**, enter the same passphrase and choose **Unlock deposit key**. **Transfer details** lets you send recovered deposits to your own testnet address. An active channel also needs its original live state.

An account recovery key restores app access. It cannot reconstruct a lost payment-wallet passphrase or channel database. For an uncertain payment, return to the original Fit and use **Check my payment receipt**. For an uncertain on-chain deposit, check the original transaction before funding again. [Owner checkout walkthrough](E2E_GUIDE.md#4-run-one-paid-fit-with-your-own-wallets) · [Fiber browser node](https://www.fiber.world/docs/build/sdk/wasm-node)

## Account access

The separate [account flow](ACCOUNTS.md) uses explicit link/sign-in messages to restore the same persisted account. It reuses the CCC chooser but does not reuse ownership-proof challenges. A linked wallet may be removed with the saved recovery key; removal revokes other sessions. Signing an account message does not authorize a payment or fund a channel.

## Dependencies

The initial connector package brought an unused P2P stack; the app instead uses the smaller adapter/controller package. `ws` is pinned through an override to 8.23.0 to remove its reported high-severity advisory. Remaining low-severity `elliptic` advisories are transitive through JoyID/CKB utilities; no patched upstream replacement is currently selected. Do not run a forced major-version downgrade to silence the audit. Review upstream releases before public/mainnet deployment.

References checked 8 December 2026: [Nervos supported connector wallets](https://docs.nervos.org/docs/integrate-wallets/ccc-wallet), [CCC packages](https://docs.ckbccc.com/en/docs/packages), [JoyID adapter](https://docs.ckbccc.com/en/docs/packages/wallet-integrations/joy-id), [message verification](https://docs.ckbccc.com/en/docs/guides/sign-message).
