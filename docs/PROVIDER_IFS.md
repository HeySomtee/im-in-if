# One provider IF, several currency branches

The provider workflow starts as a persistent planning market: people publish currencies they would accept and amounts they could release. It uses real reference prices and shared reservation accounting. Capacity is not proof of funds. A held quote can enter an exact-asset Fit when the required assets are configured, but it never deposits tokens or promises an atomic Fiber swap. Read [asset support](ASSET_SUPPORT.md) before interpreting a reference currency as a payment asset.

## Find a rate or an order

- **Currencies → Rates** estimates the payout using current market prices and the provider fee you enter. Reverse the pair or choose **Find a provider** to see matching listings.
- **Providers → Your provider IF** opens your listing editor. Choose **Manage listing** on your own row to check capacity or pause new exchanges.
- **Requests → My exchanges** shows orders you placed, your room requests and your private price watches. **Incoming orders** shows requests for your listing. Both lists show the amounts from your perspective and count requests across all pages.
- Choose **View receipt** on a completed exchange to reopen its payment details. Closing the receipt leaves the order in your history.
- **Fits** lists currency agreements made from reserved quotes.

## Funded direct currency orders

Choose **Exchange** for a two-person order. **Room Fit** lets a provider supply the missing currency in a shared proposal. **Watch price** saves a private estimate and updates it with the market. A watch places no order and reserves no inventory.

Check the currency beside each amount. A selector appears when the listing offers a choice. For **Market price**, enter the amount you want converted in **Amount to exchange**. For CKB, the app adds the fee on top. Enter **1 CKB** and **Total you pay** shows **2 CKB** including the **1 CKB** success fee. Check the estimated payout after fees. Enter your own minimum or tap **Use estimate** to copy the current amount once. Your minimum stays fixed as prices change. **Review order** asks the server to recheck the terms before you approve any funds.

A direct order lets a customer and a provider exchange supported testnet currencies at different times. Before either person approves, review the exact assets, the total each wallet will send, the amount each will receive and the fee. The order names the hosted I’m In If peer as the escrow operator. Each participant authorizes their own funds. The browser wallet must connect to submit its hold and receive its payout. After the hold arrives, the trade page can close.

1. In **Currencies**, select a provider and the currencies to exchange. A fixed order specifies the exact net payout. A market order requires a positive minimum. A market estimate can change until the provider accepts. Only a full fill at a fresh price from agreeing sources can proceed. The customer receives the full calculated payout when it is above their minimum.
2. The customer reviews the gross amount and authorizes the testnet hold in their payment wallet. If CKB is the input, 51 CKB gross can fund 50 CKB to the provider and a 1 CKB success fee. If CKB is the output, its gross amount includes that fee. Token-only orders have zero protocol fee. The provider’s separate percentage is limited to 5%.
3. When the escrow peer verifies the first hold, the provider can approve the exact amount they will release and receive. A change to those amounts requires a fresh review. Once both holds have arrived, the peer captures them, sends both payouts and verifies each receipt. The 1 CKB fee becomes an earned credit on the escrow ledger only after both payouts succeed. The fee entry has its own ledger reference.
4. Either participant can return to the order to see the outstanding step and both receipts. If a browser receiving wallet goes offline, the coordinator retains the amount owed and retries the signed invoice. Reopen the originally approved wallet to receive, or to supply a fresh invoice if the original expired. For a market order, the customer may need to reopen their wallet to issue an invoice for the exact final amount. A browser-only wallet cannot receive while its node is offline.

The decision window is 30 minutes. Keep both wallets connected while the deposits settle. Escrow checks connectivity to the channels carrying the original holds before collecting them. A connection can still drop during settlement. Once both deposits are verified and the order proceeds to payouts, each payout remains owed after the deadline.

### If the exchange stops

- Reopen the original order and choose **Check exchange status**. Do not approve another payment.
- **Waiting for Fiber confirmation** means the transfer has no final receipt. A forced channel closure can require on-chain settlement beyond the order deadline. The app checks the original hash automatically.
- **Returning** means escrow owes your original wallet the full collected deposit. Keep that wallet connected. If its invoice expires, choose **Receive my refund** when prompted. Receiving still needs a usable route in that currency.
- **Returned** means the original wallet has a verified return receipt. Check **Order details and receipts**. The other wallet may still be waiting.

After reversal starts, escrow releases uncollected holds and returns each verified deposit independently, including the fee portion. A late verified deposit follows the same return path. The order stays open for reconciliation until every deposit has a final outcome and every required return has proof. No success fee is earned. An ambiguous dispatch can require operator review.

This arrangement relies on the hosted escrow operator and its persistent node and database. Fiber verifies each leg independently. SQLite records the settlement decision and tracks each outstanding obligation. A provider's displayed capacity alone cannot fund a trade. The executable contract and the simulated restart, disconnect, failure and fee checks are in the [order service](../src/market/held-orders.ts), [Fiber adapter](../src/payments/order-rail.ts) and [order tests](../tests/held-currency-orders.test.ts). The tagged [Fiber RPC reference](https://github.com/nervosnetwork/fiber/blob/v0.11.0-rc1/crates/fiber-lib/src/rpc/README.md) and [hold lifecycle](https://www.fiber.world/docs/concept/payments/hold-invoice) document the underlying operations.

On 16 December 2026, two participants completed a fixed-price order through the app’s authenticated API using three running Fiber testnet nodes. The buyer deposited 2 CKB through a verified zero-fee relay. The provider received 1 CKB, the buyer received 0.00000001 test cWBTC, and the app credited 1 CKB to treasury after both payouts. The coordinator restarted after the buyer’s deposit and again after settlement. All four Fiber payment hashes, the channel balances, and the separate treasury credit are in the [funded order evidence](evidence/held-currency-order-testnet-20261216.json).

The unfunded native check used a new v0.11.0-rc1 node and its own keys and database. For both native CKB and the configured test cWBTC script, the actual node signed an escrow invoice, the adapter verified its terms, and the node reported the transition from open to cancelled. This check used no faucet or channel funds.

## Try both sides of a planning reservation

1. Open **Currencies → Providers → Your provider IF**. Give the desk a name, choose one to four accepted currencies and one to four output capacities, and set a visible fee from 0% to 5%.
2. Review and publish. All input branches draw from the same per-currency output pool. This browser has one provider IF; edit that pool rather than publishing duplicate liquidity. Share the provider's URL.
3. In a second account, open the provider and select **Room Fit**. Choose what to pay and receive. Enter 59 CKB in **Amount to exchange**. The total is 60 CKB including a 1 CKB success fee if the exchange completes.
4. Choose **Market price** to follow the current price. Optionally enter the least you will accept after fees. The same request waits when the price is below your minimum. Reopen it under **Requests → My exchanges** to see the current amount. Choose **Fixed amount** to propose an exact amount to receive after fees. The provider opens **Requests → Incoming orders**, selects the request and chooses **Accept fixed offer**.
5. Check the two amounts and choose **Reserve for 30 minutes** when you are ready. The amounts stay fixed while you prepare the Fit and both participants approve. Reservation uses the provider’s declared inventory. Wallet payments come later.
6. Either party can release an unapproved reservation. The inventory also returns when its reservation ends. The closed request remains in history. Choose **See live price again** to start a new request using the same currencies and payment amount.

A provider can pause new requests. Existing reservations keep their fee, amounts and deadline until released or expired. The provider cannot remove reserved output or lower inventory below a reservation. A market request follows edits to the same available branch. A change in terms requires fresh confirmation. A fixed offer is tied to the provider terms it was made against. Each requester can hold one reservation per provider and five in total.

## Price and accounting contract

Market requests use two agreeing sources for each asset. A market snapshot lasts up to 60 seconds. The request itself stays open and can use the next snapshot. Missing, stale or disputed prices pause reservation. Refreshing prices creates no new request. Reservation checks fresh prices, the exact amounts the customer saw, their after-fee minimum and remaining inventory together. Test cWBTC uses BTC only as a demonstration reference. [Market data and fee arithmetic](AI_MARKET.md#prices-and-fee-arithmetic)

A customer can instead offer two fixed amounts. The displayed receive amount already accounts for the provider fee and any CKB success fee. The provider must accept those terms before the customer can reserve. This agreement on price works without market feeds. Both participants still approve the Fit and authorize their own wallet payments.

The output pool is the amount the provider declares available to **release**. Reserve the net output; the fee retained by the provider is not also deducted from release capacity. The service conserves gross = fee + net in each quote. Different output assets have independent pools; all input branches for an output share its one pool. SQLite `BEGIN IMMEDIATE` serializes capacity checks and state changes. Two concurrent requests cannot oversubscribe it.

The primary CKB recipient bears the flat 1 CKB success fee. For CKB input, the requester commits the quoted CKB plus 1, pays the provider its requested net CKB and reserves the 1 for the treasury. For CKB output, the provider splits its gross release between the recipient and the fee reservation. For example, 1,000 CKB of reference output with a 1% provider fee leaves 990 CKB to fund, with 989 going to the recipient and 1 reserved for the treasury. The provider’s own 10 CKB fee stays with the provider. Each recipient minimum must hold after both applicable fees.

## Turn a reservation into an exact Fit

1. In **Requests**, open a held quote in the relevant list and choose **Prepare a currency Fit**. Missing exact assets are an explicit blocker.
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

## Order limits before funding

For a standalone exchange, the entered CKB amount can be at most 9,999 CKB before the 1 CKB fee. The requested fixed payout or market minimum must fit the available balance, including any CKB due to the treasury. The service checks the listing again before channel setup and approval. A market minimum can still wait for a better price. These checks leave existing payouts and refunds available.
