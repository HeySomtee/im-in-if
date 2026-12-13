# One provider IF, several currency branches

The provider workflow starts as a persistent planning market: people publish currencies they would accept and amounts they could release. It uses real reference prices and shared reservation accounting. Capacity is not proof of funds. A held quote can enter an exact-asset Fit when the required assets are configured, but it never deposits tokens or promises an atomic Fiber swap. Read [asset support](ASSET_SUPPORT.md) before interpreting a reference currency as a payment asset.

## Try both sides

1. Open **Currencies → Provider IFs → Your provider IF**. Give the desk a name, choose one to four accepted currencies and one to four output capacities, and set a visible fee from 0% to 5%.
2. Review and publish. All input branches draw from the same per-currency output pool. This browser has one provider IF; edit that pool rather than publishing duplicate liquidity. Share the provider's URL.
3. In a separate browser profile, search providers by name/note and filter the supported reference currencies. Open a provider, choose a branch, enter an input amount and optionally require a minimum **after all applicable fees**. Request a quote.
4. Review input, gross output, provider fee, net output, recipient minimum, source evidence and expiry. A quote is saved under **Your requests** but does not reserve anything yet.
5. Explicitly confirm and reserve declared capacity. The net output is held against that pool. A competing input branch cannot reserve the same output again. This is a logical capacity reservation, not funds held in a wallet, channel or escrow.
6. Before unanimous Fit approval, either requester or provider can release it. The request remains in history. Expiry releases capacity automatically on the next server read/write, including after restart. Nothing is charged for any of these steps.

A provider can pause new requests. Existing reservations retain their exact fee/amount terms and deadline until released or expired. Editing cannot remove an output or lower its capacity below current reservations. Changed provider revisions invalidate unreserved quotes. The requester can keep at most one active reservation per provider and five across providers.

## Price and accounting contract

Quotes use [the two-source reference policy](AI_MARKET.md#prices-and-fee-arithmetic): actual CKB/USDT/USDC market prices and a labeled BTC demonstration reference for test cWBTC, exact base-unit arithmetic, a fee rounded down within the declared 0–5% cap, and a checked net minimum. There is no provider-defined exchange rate or hidden spread. Quotes expire with the reference snapshot, at most 60 seconds after its fetch; a late quote can have less time remaining. Reserving never extends that deadline.

The output pool is the amount the provider declares available to **release**. Reserve the net output; the fee retained by the provider is not also deducted from release capacity. The service conserves gross = fee + net in each quote. Different output assets have independent pools; all input branches for an output share its one pool. SQLite `BEGIN IMMEDIATE` serializes capacity checks and state changes. Two concurrent requests cannot oversubscribe it.

The primary CKB recipient bears the flat 10 CKB success fee. For CKB input, the requester commits the quoted CKB plus 10, pays the provider its requested net CKB and reserves the 10 for the treasury. For CKB output, the provider splits its gross release between the recipient and the fee reservation. For example, 1,000 CKB of reference output with a 1% provider fee leaves 990 CKB to fund, with 980 going to the recipient and 10 reserved for the treasury. The provider’s own 10 CKB fee stays with the provider. Each recipient minimum must hold after both applicable fees.

## Turn a reservation into an exact Fit

1. In **Your requests**, open a held quote and choose **Prepare a currency Fit**. Missing exact assets are an explicit blocker.
2. Choose a direct two-person exchange or search and page through your shared Openings. The provider’s IF must complete all conditions, preserving its exact quote and every participant’s minimum.
3. Review transfers, gross/fee/net, asset identities, availability and the non-atomic payment boundary. Share the participant-only link. Every participant approves their own exact terms before quote expiry; approval checks the configured assets. The payer’s wallet checks the route when it prepares to send.
4. Unanimous approval commits the immutable IFs and reserves declared inventory without an expiry-based release. Old IF votes do not transfer. Changed or competing IFs invalidate pending approvals, including changes during route checks.
5. The wallet prepares each receiving invoice. The CKB contributors reserve the success fee before the payout invoices are made available. Each payer reviews and explicitly authorizes their own outgoing leg. All payout proofs and completion confirmations precede treasury collection.
6. When personal checkout completes, receipt reconciliation deducts the provider’s released inventory exactly once. This converts the reservation into spent capacity. A restart or retry cannot deduct it twice.

Committed inventory cannot be cancelled as a planning hold while money might be in flight. There is no automatic rollback or cancellation protocol for a partially paid exchange. Resolve a stalled commitment with counterparties and operator diagnosis; do not free its capacity for a competing payment.

## Failure and recovery

- An expired, paused, changed or capacity-constrained quote cannot become a new reservation. Refresh the provider and request a fresh quote.
- The server rechecks provider revision and capacity after fetching prices; a change during network latency does not create an outdated commitment.
- Same actor/request ID/payload recovers the existing mutation. Changed payload with the same ID is rejected. A retry after expiry returns the expired reservation; it never silently renews it.
- Request IDs survive local page reload. A lost reservation reply is resolved from persisted status; retry does not create a second hold. Private quote history is visible only to the requester and provider. Preparing a currency Fit shares its exact quote terms with all selected Fit participants; its review link remains participant-only.
- Quote requests are capped at 100 per browser identity per hour. Browser identities and declared capacity are not production authentication, proof of funds, custody or abuse prevention.
- Switching the output currency clears the numeric recipient minimum, including when choosing an input implicitly changes the output. Check it again in the final review.

## Evidence and code

[Provider service](../src/market/providers.ts), [regression tests](../tests/providers.test.ts), [planning study](design/studies/provider-ifs.md), [settlement study](design/studies/currency-settlement.md), [exact-asset and recovery checks](../tests/asset-settlement.test.ts). [STATUS](STATUS.md) records executed browser/provider checks and limitations. No token payment or atomicity claim follows from a capacity reservation. [The completed cWBTC rehearsal](evidence/CWBTC_REHEARSAL.md) separately demonstrates actual provider-driven multi-asset payments; test cWBTC has no monetary value.
