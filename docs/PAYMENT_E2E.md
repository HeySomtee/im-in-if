# Test a currency payment

Use the same two accounts as the barter test on CKB testnet. Open the in-app wallet on both devices. [Open Currencies](https://im-in-if-8lka.onrender.com/#providers)

- **Provider** — use the wallet that can already **send 0.000001 cWBTC** and **receive 1 CKB**.
- **Customer** — use the wallet that can already **send 2 CKB** and **receive 0.000001 cWBTC**.
- Check these amounts in **Fiber channels**. After a completed swap, the devices can switch roles to use the balance that just arrived.
- Open **Currencies** from **More** on desktop or **Menu** on the phone.

First time in the payment wallet? Follow [Prepare wallets once](E2E_GUIDE.md#3-prepare-wallets-once-for-the-paid-checks) to connect UTXO Global on desktop or JoyID on the phone.

### 1. Provider · offer the test currency

- Open **Currencies → Provider IFs**.
- If your listing already accepts CKB and offers cWBTC, go to step 2.
- Otherwise, choose **Your provider IF** and name the listing.
- Under **I would accept**, select **CKB**.
- Under **I could release**, select **cWBTC** and enter how much you can offer.
- Set the provider fee to **0%** for this example.
- Choose **Review provider IF → Publish provider IF**.

### 2. Customer · place the order

- Open the provider’s listing under **Currencies → Provider IFs**.
- Keep **Currency exchange** selected.
- Set **Pay with** to **CKB** and **Total you pay** to **2**.
- Set **Receive** to **cWBTC**.
- Choose one price.
  - **Fixed amount** — enter **0.000001** in **Receive exactly**.
  - **Market price** — enter the least cWBTC you’ll accept **after fees** in **Minimum you receive**.
- Choose **Review order**.
- Check that the CKB split reads **1 CKB to the provider + 1 CKB success fee = 2 CKB total**.
- Choose **Approve and hold 2 CKB**.
- Look for **Waiting for the provider** to confirm Fiber reserved your payment.

### 3. Provider · accept the order

- Open **Currencies → Your requests → Open order**.
- For the fixed example, choose **Accept and hold 0.000001 cWBTC**.
- For a market order, choose **Accept and hold** when it shows an amount that meets the customer’s minimum.
- Finish before **Funding ends**, 30 minutes after the customer opened the order.

### 4. Both · check what arrived

- At **Exchange complete**, open **Order details and receipts**.
- In the customer’s wallet, find the cWBTC payout marked **Paid**.
- In the provider’s wallet, find the **1 CKB** payout marked **Paid**.
- Check **Earned escrow fee** for the **1 CKB** accounting credit after both payouts.
- Save the order reference and payout hashes for your E2E record.

### If Fiber cannot find a route

- Open **Existing channel balances** on the order.
- Compare the fixed example with the usable balance in each direction.

| Wallet | Can send | Can receive |
| --- | --- | --- |
| Customer | 2 CKB | 0.000001 cWBTC |
| Provider | 0.000001 cWBTC | 1 CKB |

- Retry the original order if an existing route is available through another peer.
- If you need a new channel, review its limits under **Direct channel setup** before choosing **Approve channel setup**.
- If the peer needs to accept or supply funds, give the operator the public ID under **Channel request details**. [Funding instructions](E2E_GUIDE.md#if-a-channel-needs-funding)

### If you leave or the order expires

- Reopen **Currencies → Your requests → Open order** using the same account and original browser wallet.
- Choose **Check exchange status**.
- If prompted, choose **Receive my payout** or **Receive my refund**.
- Keep the receiving wallet online while its payment arrives.
- On expiry, check for a released hold or a return receipt in the original currency.

### Market orders and price watches

- If the rate falls below the minimum, the customer’s hold waits for a qualifying price until **Funding ends**.
- Choose **Watch price → Watch this price** to follow the rate without funding an order.

Trading an item for CKB? Follow the [paid ticket walkthrough](E2E_GUIDE.md#4-complete-a-paid-ticket-trade).
