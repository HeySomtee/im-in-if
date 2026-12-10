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

The server stores signed identity, scheme and verification time, not a private key or complete signature. A successful proof does not certify a client-supplied CKB address, migrate existing IFs to a new identity, authorize a payment, fund a channel or recover a browser session. Fiber remains a separate explicitly paired local node until a self-custodial funding/signing flow is implemented.

## Account access

The separate [account flow](ACCOUNTS.md) uses explicit link/sign-in messages to restore the same persisted account. It reuses the CCC chooser but does not reuse ownership-proof challenges. A linked wallet may be removed with the saved recovery key; removal revokes other sessions. Signing an account message does not authorize a payment or fund a channel.

## Dependencies

The initial connector package brought an unused P2P stack; the app instead uses the smaller adapter/controller package. `ws` is pinned through an override to 8.23.0 to remove its reported high-severity advisory. Remaining low-severity `elliptic` advisories are transitive through JoyID/CKB utilities; no patched upstream replacement is currently selected. Do not run a forced major-version downgrade to silence the audit. Review upstream releases before public/mainnet deployment.

References checked 8 December 2026: [Nervos supported connector wallets](https://docs.nervos.org/docs/integrate-wallets/ccc-wallet), [CCC packages](https://docs.ckbccc.com/en/docs/packages), [JoyID adapter](https://docs.ckbccc.com/en/docs/packages/wallet-integrations/joy-id), [message verification](https://docs.ckbccc.com/en/docs/guides/sign-message).
