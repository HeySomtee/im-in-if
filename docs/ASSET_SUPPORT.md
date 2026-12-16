# Contributing and receiving different currencies

Owner request, 9 December 2026: a participant can contribute CKB while the receiving IF asks for USDT. This is a payout preference within a Fit, not a request for a custodial app balance.

## Find a currency in your wallet

Open **Wallet → Assets**. **On-chain** shows funds at your wallet address. **Can send** and **Can receive** show available capacity in ready Fiber channels. A payment can still require a route with enough capacity for its full amount.

- Select a currency row to open its Fiber controls. Choose **Manage channels** to inspect a ready channel.
- Tap the star beside a currency to pin it. This browser remembers up to three pins for your account.
- With five or more currencies, use **Search assets** or **Hide zero**. Pending requests, incoming capacity and unavailable balances stay visible. Use **Next** for the next six rows.
- After a deposit, choose **Refresh balances** (the circular arrow on phones).

The wallet supports up to 32 configured assets including CKB. Each token needs its own verified identity and funded route. The [wallet tests](../tests/asset-ledger.test.ts) use simulated assets to check this limit.

## Capability boundary

Fiber supports native CKB and supported UDT channels. Ordinary routing carries the same asset through channels with sufficient directional liquidity. A network supporting two assets does not supply an exchange rate or automatically convert between them. [Nervos explanation, September 29](https://www.nervos.org/knowledge-base/how_payment_channel_networks_support_multiple_assets).

The broader CCH multi-asset implementation is still shown as an open PR when checked on December 9. Its scope is Lightning BTC against native CKB and allowlisted UDTs, not a universal CKB-to-any-token withdrawal API. [Upstream implementation](https://github.com/nervosnetwork/fiber/pull/1257). The app remains pinned to [v0.11.0-rc1](https://github.com/nervosnetwork/fiber/releases/tag/v0.11.0-rc1), a testnet/devnet release candidate.

## Intended Fit behavior

- A contributor specifies the asset and maximum they will pay. A recipient specifies the exact asset and minimum they must receive.
- A conversion provider can be another participant: receive CKB and supply the requested token. Its quote is an explicit conditional offer; matching must satisfy all three parties. The matcher never invents a price or equates token symbols.
- Asset identities use network plus full type script, with verified decimals and metadata. A free-text “USDT” resource is not an authenticated USDT asset. Do not relabel another stablecoin as USDT.
- Before approval show exact amounts, provider, price basis, reservation deadline, applicable fees and recipient net. Market requests can refresh before reservation. Fixed customer terms require provider acceptance. After unanimous approval the immutable agreement remains payable. Each invoice has its own expiry. Changed terms require new approvals.
- Use the 1 CKB policy for new quotes and preserve the stored fee on old quotes: a Fit with a CKB payout reserves it from the primary CKB recipient’s gross. If that recipient is a conversion provider, its quoted CKB minimum is net of that fee. Do not charge a second protocol fee or silently deduct CKB from a token balance.
- Different assets are conserved independently in integer base units. Check available channels and liquidity for every payment leg. Payment receipts must bind both amount and exact asset.
- Our current sequential payment service is not an atomic swap. A converter offer alone does not add atomicity or eliminate one-sided settlement risk. Any real conversion integration needs an explicit provider protocol, expiry/retry/recovery behavior and verified receipts for both sides before it can be enabled.

## Implemented path and deployment prerequisites

The exact-asset adapter, provider-to-Fit review, individual approvals, dry-run checks and separate asset receipts are implemented. A reserved quote can form a direct exchange or complete an existing Opening. The matcher preserves each participant’s minimum. The local rehearsal now has **native CKB and official testnet cWBTC**, with verified receipts for both sides of a provider exchange. Genuine USDT/USDC identities and routes remain externally unverified. Unsupported symbols stay unavailable for settlement.

`/#network` exposes configured asset identities and historical paired-node channels. The participant’s `/wallet` shows their own channels. A configured token uses the full type script and verified decimals, a testnet network and a public provenance URL. Its canonical resource is `fiber:` plus SHA-256 of the network and Molecule-encoded script. The registry rejects duplicate symbols/scripts. Invoice verification requires the exact serialized `udt_script`; native CKB invoices must contain no UDT script. Historical configured aliases remain reserved even when configuration disappears.

To add an asset, the operator must independently verify its issuance, network, type script, decimals and provenance, then add it to the private Fiber config as described in [setup](FIBER_SETUP.md). Configuration does not authenticate an issuer or fund a channel. Never call another test token USDT. The UI only offers configured identities; the provider price desk covers CKB/USDT/USDC plus a clearly labeled BTC reference for test cWBTC.

[Provider settlement](PROVIDER_IFS.md) binds every monetary asset in the selected Fit, not just the conversion pair. Personal checkouts verify the exact configured assets at approval and check a route from each payer’s wallet before its send. Once approved, separate payments can still fail independently; this is not an atomic swap or an app deposit/withdrawal balance.

[Regression tests](../tests/asset-settlement.test.ts) and [browser evidence](design/studies/currency-settlement.md) use synthetic UDT identities to verify asset binding, failure, retry, concurrency and restart behavior. [Real CKB receipts](evidence/FIBER_REHEARSAL.md) establish the original native payout and later fee. [The later cWBTC rehearsal](evidence/CWBTC_REHEARSAL.md) establishes actual provider-driven, sequential two-asset payments and inventory reconciliation.

Next external proof for stablecoins: verify their genuine issuance and funded routes, then obtain explicit authorization before additional testnet transfers. Do not unlock an unverified symbol merely because its market price is available.
