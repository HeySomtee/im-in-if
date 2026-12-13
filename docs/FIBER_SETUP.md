# Local Fiber testnet setup

The ordinary app runs without Fiber configuration. For a **new participant-funded trade**, use the [payment-wallet setup](WALLETS.md#fund-a-personal-payment-wallet) and [owner checkout guide](E2E_GUIDE.md#4-run-one-paid-fit-with-your-own-wallets). The operator must have a reachable testnet peer, treasury and suitable liquidity. [Render operations](HOSTING.md)

## Archived operator-funded rehearsal setup

The original run used three separately funded Fiber v0.11.0-rc1 nodes with distinct identities. Their RPC endpoints used loopback. Participants paired the original wallets, approved a synthetic laptop exchange, and explicitly authorized its gross payout and subsequent seller-sent fee. Reopen the saved records through the [archived walkthrough](E2E_GUIDE.md#6-inspect-the-previously-settled-currency-swap). New monetary Fits use personal checkout and its buyer-funded split.

The archived configuration had this shape. Keep the original pairing values and node stores private.

```json
{
  "protocolWallet": "protocol",
  "wallets": [
    {"id":"payer","label":"Demo payer","endpoint":"http://127.0.0.1:8227","pubkey":"REPLACE_WITH_66_HEX_NODE_PUBKEY","pairingHash":"REPLACE_WITH_64_HEX_SHA256_OF_PRIVATE_CODE"},
    {"id":"recipient","label":"Jules","endpoint":"http://127.0.0.1:8237","pubkey":"REPLACE_WITH_DIFFERENT_NODE_PUBKEY","pairingHash":"REPLACE_WITH_DIFFERENT_CODE_HASH"},
    {"id":"protocol","label":"Protocol treasury","endpoint":"http://127.0.0.1:8247","pubkey":"REPLACE_WITH_TREASURY_PUBKEY"}
  ]
}
```

Set `FIBER_CONFIG` to use another private config path. `.fiber/` is ignored. `IF_DATA_DIR` chooses the SQLite directory. Back up that database with the corresponding node stores: it holds pairing ownership, approvals, attempts and secret invoice preimages. Never share it as evidence.

## December 10 rehearsal environment

Three nodes were installed from the verified Windows release and funded with 10,000 faucet CKB each. The payer-to-recipient and recipient-to-treasury channels were ready for that rehearsal. Their configured capacities were 5,000 CKB and 500 CKB respectively; reserves reduce immediately spendable amounts. The authorized native-CKB payout and fee are now recorded in [the rehearsal evidence](evidence/FIBER_REHEARSAL.md). Setup/funding alone would not establish that result.

The active identities migrated to Render. The ignored local `.fiber/` directories are backups. Starting them alongside the hosted nodes or replacing newer channel state with an old backup can lose funds. Keep all private configuration and node data out of logs and Git. [Hosting](HOSTING.md)

## Archived receipt recovery

Reload/status checks recover the same saved payment hash. Pending/uncertain attempts cannot be resent. A confirmed route failure may retry the same open invoice; an expired, never-sent invoice can be explicitly renewed only after both nodes confirm its unsent state. Lost creation replies recover the same original before renewal; old hashes remain in history. Previously sent or uncertain expired invoices cannot be replaced automatically. Original node identities/network/version stay bound to the attempt. Restore the original configuration if it changes. Verified receipts remain visible offline.

## Optional exact token configuration

The December 10 deployment configured official test cWBTC and native CKB. Add an `assets` array only after verifying an issuance independently. Each entry requires `symbol` (unique uppercase symbol), `label`, `decimals` (0–18), `network: "CKB testnet"`, `source` (public HTTPS provenance URL), and `typeScript: { code_hash, hash_type, args }`. Use the actual CKB type script; never paste the synthetic values from tests. The app derives the canonical resource identity and serializes the script into invoice validation. Provider branches currently require the reference desk’s exact CKB/USDT/USDC precision.

Restart, inspect **Wallets → Network readiness**, and compare the displayed identity to the verified source. Fund matching testnet asset channels independently. **Check route** is read-only and reserves no liquidity; it is repeated before actual authorization. The original two-asset receipts are documented in the [cWBTC rehearsal](evidence/CWBTC_REHEARSAL.md). See [asset support](ASSET_SUPPORT.md).
