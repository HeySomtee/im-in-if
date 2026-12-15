# One provider IF, several currency branches

The provider workflow starts as a persistent planning market: people publish currencies they would accept and amounts they could release. It uses real reference prices and shared reservation accounting. Capacity is not proof of funds. A held quote can enter an exact-asset Fit when the required assets are configured, but it never deposits tokens or promises an atomic Fiber swap. Read [asset support](ASSET_SUPPORT.md) before interpreting a reference currency as a payment asset.

## Try both sides

1. Open **Currencies → Provider IFs → Your provider IF**. Give the desk a name, choose one to four accepted currencies and one to four output capacities, and set a visible fee from 0% to 5%.
2. Review and publish. All input branches draw from the same per-currency output pool. This browser has one provider IF; edit that pool rather than publishing duplicate liquidity. Share the provider's URL.
3. In a second account, open the provider, choose what to pay and receive, and enter your **total** payment. A total of 60 CKB includes 50 CKB for the provider and 10 CKB for the success fee if the exchange completes.
4. Choose **Market price** to follow the current price. Optionally enter the least you will accept after fees. The same request waits when the price is below your minimum. Reopen it under **Your requests** to see the current amount. Choose **Fixed amount** to propose an exact amount to receive after fees. The provider opens that request and chooses **Accept fixed offer**.
5. Check the two amounts and choose **Reserve for 30 minutes** when you are ready. The amounts stay fixed while you prepare the Fit and both participants approve. Reservation uses the provider’s declared inventory. Wallet payments come later.
6. Either party can release an unapproved reservation. The inventory also returns when its reservation ends. The closed request remains in history. Choose **See live price again** to start a new request using the same currencies and payment amount.

A provider can pause new requests. Existing reservations keep their fee, amounts and deadline until released or expired. The provider cannot remove reserved output or lower inventory below a reservation. A market request follows edits to the same available branch. A change in terms requires fresh confirmation. A fixed offer is tied to the provider terms it was made against. Each requester can hold one reservation per provider and five in total.

## Price and accounting contract

Market requests use two agreeing sources for each asset. A market snapshot lasts up to 60 seconds. The request itself stays open and can use the next snapshot. Missing, stale or disputed prices pause reservation. Refreshing prices creates no new request. Reservation checks fresh prices, the exact amounts the customer saw, their after-fee minimum and remaining inventory together. Test cWBTC uses BTC only as a demonstration reference. [Market data and fee arithmetic](AI_MARKET.md#prices-and-fee-arithmetic)

A customer can instead offer two fixed amounts. The displayed receive amount already accounts for the provider fee and any CKB success fee. The provider must accept those terms before the customer can reserve. This agreement on price works without market feeds. Both participants still approve the Fit and authorize their own wallet payments.

The output pool is the amount the provider declares available to **release**. Reserve the net output; the fee retained by the provider is not also deducted from release capacity. The service conserves gross = fee + net in each quote. Different output assets have independent pools; all input branches for an output share its one pool. SQLite `BEGIN IMMEDIATE` serializes capacity checks and state changes. Two concurrent requests cannot oversubscribe it.

The primary CKB recipient bears the flat 10 CKB success fee. For CKB input, the requester commits the quoted CKB plus 10, pays the provider its requested net CKB and reserves the 10 for the treasury. For CKB output, the provider splits its gross release between the recipient and the fee reservation. For example, 1,000 CKB of reference output with a 1% provider fee leaves 990 CKB to fund, with 980 going to the recipient and 10 reserved for the treasury. The provider’s own 10 CKB fee stays with the provider. Each recipient minimum must hold after both applicable fees.

## Turn a reservation into an exact Fit

1. In **Your requests**, open a held quote and choose **Prepare a currency Fit**. Missing exact assets are an explicit blocker.
2. Choose a direct two-person exchange or search and page through your shared Openings. The provider’s IF must complete all conditions, preserving its exact quote and every participant’s minimum.
3. Both participants open **Currencies → Currency Fits**, review transfers and fees, and approve their exact terms before the reservation deadline. The payer’s wallet checks the route when preparing to send.
4. Unanimous approval commits the immutable IFs and reserves declared inventory without an expiry-based release. Old IF votes do not transfer. Changed or competing IFs invalidate pending approvals, including changes during route checks.
5. The wallet prepares each receiving invoice. The CKB contributors reserve the success fee before the payout invoices are made available. Each payer reviews and explicitly authorizes their own outgoing leg. All payout proofs and completion confirmations precede treasury collection.
6. When personal checkout completes, receipt reconciliation deducts the provider’s released inventory exactly once. This converts the reservation into spent capacity. A restart or retry cannot deduct it twice.

Committed inventory cannot be cancelled as a planning hold while money might be in flight. There is no automatic rollback or cancellation protocol for a partially paid exchange. Resolve a stalled commitment with counterparties and operator diagnosis; do not free its capacity for a competing payment.

## Failure and recovery

- If the market is below your minimum, leave the quote open or return later. The market quote can recover when the price or inventory changes. A released or expired reservation is closed. Start a new quote to reserve again. Older requests made under the snapshot-expiry policy retain their recorded amounts and deadlines.
- The server rechecks provider revision and capacity after fetching prices; a change during network latency does not create an outdated commitment.
- Same actor/request ID/payload recovers the existing mutation. Changed payload with the same ID is rejected. A retry after expiry returns the expired reservation; it never silently renews it.
- Request IDs survive local page reload. A lost reservation reply is resolved from persisted status; retry does not create a second hold. Private quote history is visible only to the requester and provider. Preparing a currency Fit shares its exact quote terms with all selected Fit participants; its review link remains participant-only.
- Quote requests are capped at 100 per browser identity per hour. Browser identities and declared capacity are not production authentication, proof of funds, custody or abuse prevention.
- Switching the output currency clears the numeric recipient minimum, including when choosing an input implicitly changes the output. Check it again in the final review.

## Evidence and code

[Provider service](../src/market/providers.ts), [regression tests](../tests/providers.test.ts), [planning study](design/studies/provider-ifs.md), [settlement study](design/studies/currency-settlement.md), [exact-asset and recovery checks](../tests/asset-settlement.test.ts). [STATUS](STATUS.md) records executed browser/provider checks and limitations. No token payment or atomicity claim follows from a capacity reservation. [The completed cWBTC rehearsal](evidence/CWBTC_REHEARSAL.md) separately demonstrates actual provider-driven multi-asset payments; test cWBTC has no monetary value.
