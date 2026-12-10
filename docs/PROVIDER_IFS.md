# One provider IF, several currency branches

The provider workflow is a persistent planning market: people publish currencies they would accept and amounts they could release. It uses real reference prices and shared reservation accounting. It does **not** verify those funds, deposit tokens, or execute a Fiber swap. Read [asset support](ASSET_SUPPORT.md) before interpreting a reference currency as a payment asset.

## Try both sides

1. Open **Currencies → Provider IFs → Your provider IF**. Give the desk a name, choose one to three accepted currencies and one to three output capacities, and set a visible fee from 0% to 5%.
2. Review and publish. All input branches draw from the same per-currency output pool. This browser has one provider IF; edit that pool rather than publishing duplicate liquidity. Share the provider's URL.
3. In a separate browser profile, search providers by name/note and filter the three reference currencies. Open a provider, choose a branch, enter an input amount and optionally require a minimum **after the provider fee**. Request a quote.
4. Review input, gross output, provider fee, net output, recipient minimum, source evidence and expiry. A quote is saved under **Your requests** but does not reserve anything yet.
5. Explicitly confirm and reserve declared capacity. The net output is held against that pool. A competing input branch cannot reserve the same output again. This is a logical capacity reservation, not funds held in a wallet, channel or escrow.
6. Either requester or provider can release it. The request remains in history. Expiry releases capacity automatically on the next server read/write, including after restart. Nothing is charged for any of these steps.

A provider can pause new requests. Existing reservations retain their exact fee/amount terms and deadline until released or expired. Editing cannot remove an output or lower its capacity below current reservations. Changed provider revisions invalidate unreserved quotes. The requester can keep at most one active reservation per provider and five across providers.

## Price and accounting contract

Quotes use [the two-source reference policy](AI_MARKET.md#prices-and-fee-arithmetic): actual CKB/USDT/USDC market prices, exact base-unit arithmetic, a fee rounded down within the declared 0–5% cap, and a checked net minimum. There is no provider-defined exchange rate or hidden spread. Quotes expire with the reference snapshot, at most 60 seconds after its fetch; a late quote can have less time remaining. Reserving never extends that deadline.

The output pool is the amount the provider declares available to **release**. Reserve the net output; the fee retained by the provider is not also deducted from release capacity. The service conserves gross = fee + net in each quote. Different output assets have independent pools; all input branches for an output share its one pool. SQLite `BEGIN IMMEDIATE` serializes capacity checks and state changes. Two concurrent requests cannot oversubscribe it.

The separate **10 CKB Fit success fee** is excluded from these planning quotes. No protocol fee is collected here. A future payable Fit must still apply the existing primary-CKB-recipient rule and check that recipient's minimum after the protocol fee. A provider's CKB minimum cannot bypass it. Planning reservations are deliberately not inserted into generic IFs/approvals, because the exact token identities, funded routes and both asset legs have not been verified.

## Failure and recovery

- An expired, paused, changed or capacity-constrained quote cannot become a new reservation. Refresh the provider and request a fresh quote.
- The server rechecks provider revision and capacity after fetching prices; a change during network latency does not create an outdated commitment.
- Same actor/request ID/payload recovers the existing mutation. Changed payload with the same ID is rejected. A retry after expiry returns the expired reservation; it never silently renews it.
- Request IDs survive local page reload. A lost reservation reply is resolved from persisted status; retry does not create a second hold. Quotes and reservation details are visible only to their requester and provider.
- Quote requests are capped at 100 per browser identity per hour. Browser identities and declared capacity are not production authentication, proof of funds, custody or abuse prevention.
- Switching the output currency clears the numeric recipient minimum, including when choosing an input implicitly changes the output. Check it again in the final review.

## Evidence and code

[Provider service](../src/market/providers.ts), [regression tests](../tests/providers.test.ts), [screen study](design/studies/provider-ifs.md). [STATUS](STATUS.md) records executed browser/provider checks and limitations. No token payment, cross-asset settlement receipt or atomicity claim follows from a capacity reservation.
