# Local Fiber testnet setup

The ordinary app works without Fiber configuration. Payment controls remain unavailable until two distinct participant nodes and a treasury node are configured and have usable channels. This is a local testnet demonstration, not a public custody service.

## Reproduce

1. Use the official [Fiber v0.11.0-rc1 release](https://github.com/nervosnetwork/fiber/releases/tag/v0.11.0-rc1), verify its published checksum, and follow the [basic transfer guide](https://www.fiber.world/docs/quick-start/basic-transfer) using the pinned release's RPC schema. The guide may describe a different version; the app requires 0.11.0-rc1.
2. Create three independent node data directories and keys outside Git. Configure CKB testnet and bind RPC to loopback. The local rehearsal uses payer RPC8227/P2P8228, recipient RPC8237/P2P8238 and treasury RPC8247/P2P8248. Keep passwords, node keys and stores private.
3. Fund testnet funding addresses from the [Nervos faucet](https://faucet.nervos.org/). Connect nodes and open payer-to-recipient and recipient-to-treasury channels. Wait for ChannelReady before proceeding. Do not open overlapping transactions against the same unconfirmed funding cells.
4. Create `.fiber/app-config.json` using the shape below. Read each identity from `node_info`; do not use guessed or duplicated keys. Generate independent random pairing codes, store only their SHA-256 hashes in this config, and give each participant their code privately.
5. Run `npm run demo`. In separate browser profiles, open Wallets and pair each local testnet node once. Browser cookies retain the association. Pairing a CKB extension is a separate optional action.
6. Publish native CKB IFs and approve the same Fit. For the fee example: buyer gives 1,210 CKB for one explicitly synthetic demo laptop; Jules gives that demo item and needs 1,200 CKB. Review the gross/fee/net quote in both browsers.
7. Jules creates the payout invoice. Buyer reviews the final destination/hash/amount and authorizes it. Wait for a verified receipt. Each participant confirms the synthetic exchange completed. Jules then prepares and authorizes the 10 CKB fee. Never mistake this rehearsal for an actual device handover.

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

## Existing local environment

Three nodes were installed from the verified Windows release and funded with 10,000 faucet CKB each. Payer-to-recipient and recipient-to-treasury channels are ready. Their configured capacities were 5,000 CKB and 500 CKB respectively; reserves reduce immediately spendable amounts. The authorized native-CKB payout and fee are now recorded in [the rehearsal evidence](evidence/FIBER_REHEARSAL.md). Setup/funding alone would not establish that result.

On this computer the app config, node passwords and private pairing codes are under the ignored `.fiber/` directory. Do not print them in logs or commit them. After restart, reconnect peers if needed, inspect channel state and resume saved attempts. Do not blindly recreate channels or invoices.

## Recovery

Reload/status checks recover the same saved payment hash. Pending/uncertain attempts cannot be resent. A confirmed route failure may retry the same open invoice; an expired, never-sent invoice can be explicitly renewed only after both nodes confirm its unsent state. Lost creation replies recover the same original before renewal; old hashes remain in history. Previously sent or uncertain expired invoices cannot be replaced automatically. Original node identities/network/version stay bound to the attempt. Restore the original configuration if it changes. Verified receipts remain visible offline.

## Optional exact token configuration

The real local configuration currently has no token assets. Add an `assets` array only after verifying an issuance independently. Each entry requires `symbol` (unique uppercase symbol), `label`, `decimals` (0–18), `network: "CKB testnet"`, `source` (public HTTPS provenance URL), and `typeScript: { code_hash, hash_type, args }`. Use the actual CKB type script; never paste the synthetic values from tests. The app derives the canonical resource identity and serializes the script into invoice validation. Provider branches currently require the reference desk’s exact CKB/USDT/USDC precision.

Restart, inspect **Wallets → Network readiness**, and compare the displayed identity to the verified source. Fund matching testnet asset channels independently. **Check route** is read-only and reserves no liquidity; it is repeated before actual authorization. Real token transfer evidence is still absent in this deployment. See [asset support](ASSET_SUPPORT.md).
