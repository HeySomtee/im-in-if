# Contributing and receiving different currencies

Owner request, 9 December 2026: a participant can contribute CKB while the receiving IF asks for USDT. This is a payout preference within a Fit, not a request for a custodial app balance.

## Capability boundary

Fiber supports native CKB and supported UDT channels. Ordinary routing carries the same asset through channels with sufficient directional liquidity. A network supporting two assets does not supply an exchange rate or automatically convert between them. [Nervos explanation, September 29](https://www.nervos.org/knowledge-base/how_payment_channel_networks_support_multiple_assets).

The broader CCH multi-asset implementation is still shown as an open PR when checked on December 9. Its scope is Lightning BTC against native CKB and allowlisted UDTs, not a universal CKB-to-any-token withdrawal API. [Upstream implementation](https://github.com/nervosnetwork/fiber/pull/1257). The app remains pinned to [v0.11.0-rc1](https://github.com/nervosnetwork/fiber/releases/tag/v0.11.0-rc1), a testnet/devnet release candidate.

## Intended Fit behavior

- A contributor specifies the asset and maximum they will pay. A recipient specifies the exact asset and minimum they must receive.
- A conversion provider can be another participant: receive CKB and supply the requested token. Its quote is an explicit conditional offer; matching must satisfy all three parties. The matcher never invents a price or equates token symbols.
- Asset identities use network plus full type script, with verified decimals and metadata. A free-text “USDT” resource is not an authenticated USDT asset. Do not relabel another stablecoin as USDT.
- Before approval show exact amounts, provider, rate, quote expiry, network/routing/conversion fees and recipient net. An expired or unavailable quote cannot produce a new approval or authorization. Changed terms require new approvals.
- Keep the existing 10 CKB policy: a Fit with a CKB payout reserves it from the primary CKB recipient’s gross. If that recipient is a conversion provider, its quoted CKB minimum is net of that fee. Do not charge a second protocol fee or silently deduct CKB from a token balance.
- Different assets are conserved independently in integer base units. Check available channels and liquidity for every payment leg. Payment receipts must bind both amount and exact asset.
- Our current sequential payment service is not an atomic swap. A converter offer alone does not add atomicity or eliminate one-sided settlement risk. Any real conversion integration needs an explicit provider protocol, expiry/retry/recovery behavior and verified receipts for both sides before it can be enabled.

## Current implementation and missing prerequisites

The app currently implements native CKB testnet payments only, through separately paired server-operated nodes. Wallet connection does not create an app deposit balance. No USDT issuance, conversion provider, funded token channel or successful cross-asset settlement has been verified for this deployment. Keep unsupported assets unavailable in financial controls until those facts and failure/restart tests exist; never present a mock quote as executable.

The [provider planning workflow](PROVIDER_IFS.md) now supports public multi-branch terms, real market-reference quotes and shared-capacity reservations. This does not enable any unsupported financial control or authenticate a token symbol; reservations cannot create payable Fits.

Next integration: identify a genuine supported USDT issuance and provider, pin their asset identity and protocol, verify both payment legs on testnet, then expose the asset in a capability-driven searchable selector. No live funds have been moved for this research.
