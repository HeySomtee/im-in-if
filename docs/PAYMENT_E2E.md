# Test a currency payment

Already tested barter? Start here with the same two accounts. On the **desktop**, open **More → Currencies → Provider IFs**. On the **phone**, open **Menu → Currencies → Provider IFs**. Use CKB testnet on both. [Open the app](https://im-in-if-8lka.onrender.com/#providers)

### 1. Phone · offer the test currency

Use your existing listing if it accepts CKB and offers cWBTC. Otherwise choose **Your provider IF** and name it so the desktop user can find it. Under **I would accept**, select **CKB**. Under **I could release**, select **cWBTC** and enter the available amount. Use a **0%** provider fee for this example. Select **Review provider IF → Publish provider IF**.

### 2. Desktop · place the order

Open the phone’s listing. Keep **Currency exchange** selected. Set **Pay with** to **CKB**, **Total you pay** to **2**, and **Receive** to **cWBTC**. Choose **Fixed amount** and enter **0.000001** in **Receive exactly**. Select **Review order**.

The desktop pays **2 CKB total** and gets **0.000001 test cWBTC**. The phone gets **1 CKB**. The other **1 CKB** is the success fee. In the payment wallet, check these numbers and any channel funding limits, then select **Approve and hold 2 CKB**. Wait for **Waiting for the provider**. Fiber has reserved the desktop’s payment.

### 3. Phone · accept the order

Choose **Menu → Currencies → Your requests → Open order**. Check what you give and receive, then select **Accept and hold 0.000001 cWBTC**. Both holds must arrive within 30 minutes of opening the order. Each person approves once and can come back separately.

### 4. Both · check what arrived

In **Exchange complete → Order details and receipts**, find each wallet’s payout marked **Paid**. The desktop received cWBTC and the phone received CKB. **Earned escrow fee** records the 1 CKB accounting credit after both payouts. You can save the order reference and payout hashes as evidence.

**Wallet says it needs capacity?** A payout needs room to arrive in the *receiving currency*. This example needs the following usable amounts. A pending channel still needs peer acceptance or funding. If the app shows **Channel request details**, give the public request ID to the pilot operator. Keep your wallet open while its channel opens. [Funding and operator instructions](E2E_GUIDE.md#if-a-channel-needs-funding)

| Wallet | Can send | Can receive |
| --- | --- | --- |
| Desktop customer | 2 CKB | 0.000001 cWBTC |
| Phone provider | 0.000001 cWBTC | 1 CKB |

**Stepped away or timed out?** Open **Currencies → Your requests → Open order** with the same account and original browser wallet. Use **Check exchange status** to read the existing order. If prompted, choose **Receive my payout** or **Receive my refund** and keep that wallet online while it receives. An uncollected hold releases. A collected deposit due back returns in its original currency with a return receipt. Resume the original order to check it.

**Want to try a live price?** Choose **Market price** and enter the smallest amount you would accept *after fees* in **Minimum you receive**. The provider can accept when a fresh price meets that minimum. To watch without funding, choose **Watch price → Watch this price**. A pair with only that option supports estimates. A funded test requires a configured testnet escrow and a route for both assets.

Trading a physical item for CKB instead? Use the [paid ticket walkthrough](E2E_GUIDE.md#4-complete-a-paid-ticket-trade).
