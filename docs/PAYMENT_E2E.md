# Swap 2 test CKB for 0.000001 test cWBTC

**Phone pays 2 CKB. Desktop gets 1 CKB. Phone gets 0.000001 cWBTC.** The remaining 1 CKB is the success fee.

## Before you start

- **Both** — Open the [payment wallet](https://im-in-if-8lka.onrender.com/wallet) in the browser you used last time.
- **Both** — Choose **Connect testnet peer** if prompted. Check **Assets** for each currency.

| Device | Can send at least | Can receive at least |
| --- | --- | --- |
| Desktop | 0.000001 cWBTC | 1 CKB |
| Phone | 2 CKB | 0.000001 cWBTC |

If both rows match, use the channels you have. [First-time wallet setup](E2E_GUIDE.md#3-prepare-wallets-once-for-the-paid-checks) · [Channel help](E2E_GUIDE.md#if-a-channel-needs-funding)

## 1. Desktop · list the cWBTC

- [ ] **Desktop** — Open **More → Currencies → Providers**. [Open listings](https://im-in-if-8lka.onrender.com/#providers)
- [ ] **Desktop** — If your active listing accepts CKB and offers at least **0.000001 cWBTC**, note its name and skip to step 2.
- [ ] **Desktop** — Open **Your provider IF**. Give the listing a name you’ll recognize on the phone.
- [ ] **Desktop** — Under **I accept**, select **CKB**.
- [ ] **Desktop** — Under **I can send**, select **cWBTC** and enter **0.000001**.
- [ ] **Desktop** — Set **Provider fee** to **0%** for this test.
- [ ] **Desktop** — Choose **Review provider IF → Publish provider IF**. If editing, choose **Save provider IF**.

## 2. Phone · place the order

- [ ] **Phone** — Open **Menu → Currencies → Providers**.
- [ ] **Phone** — Find the name from step 1. Tap **View exchange terms**.
- [ ] **Phone** — Keep **Exchange** selected.
- [ ] **Phone** — Check the currencies beside the amounts. **CKB** goes first, **cWBTC** second.
- [ ] **Phone** — Enter **1** in **Amount to exchange**. Check **Total you pay** is **2 CKB**.
- [ ] **Phone** — Select **Fixed amount**. Enter **0.000001** in **Receive exactly**.
- [ ] **Phone** — Tap **Review order**. Check the **2 CKB** total includes the **1 CKB** fee.
- [ ] **Phone** — Tap **Approve and hold 2 CKB** once.
- [ ] **Phone** — When you see **Waiting for the provider**, switch to desktop.

## 3. Desktop · accept the order

- [ ] **Both** — Keep both wallets online until the deposits are confirmed.

- [ ] **Desktop** — Open **More → Currencies → Requests → Incoming orders**. [Open incoming orders](https://im-in-if-8lka.onrender.com/#providers/requests?role=incoming)
- [ ] **Desktop** — Choose **Open order** for the order from step 2.
- [ ] **Desktop** — Check you’ll send **0.000001 cWBTC** and receive **1 CKB**.
- [ ] **Desktop** — Choose **Accept and hold 0.000001 cWBTC** before **Funding ends**.

## 4. Both · check what arrived

- [ ] **Both** — Keep the wallets online for the payouts. At **Exchange complete**, tap the bottom update if minimized. Open **Order details and receipts**.
- [ ] **Phone** — Look for **0.000001 cWBTC** marked **Paid**.
- [ ] **Desktop** — Look for **1 CKB** marked **Paid**.
- [ ] **Both** — Check **Earned escrow fee** shows **1 CKB**. Save the order reference and both payout hashes.

The incoming payment increases **Assets → Can send** for that currency. **On-chain** shows on-chain deposits separately.

## If you leave or get stuck

- **Both** — Reopen the same order under **Currencies → Requests**. Choose **My exchanges** on Phone or **Incoming orders** on Desktop, then **Open order** in the original browser.
- **Both** — Tap **Check exchange status** before retrying. Use **Receive my payout** or **Receive my refund** if prompted.
- **Both** — If the route fails, compare **Existing channel balances** with the table above.
- **Both** — If a new channel is needed, review the limits under **Direct channel setup** before choosing **Approve channel setup** on the affected device.
- **Both** — If the peer must accept, copy the public ID under **Channel request details** for the operator.
- **Both** — If the order expires, check for a released hold or a refund in the original currency.

## Optional · try a market order

- **Phone** — In step 2, choose **Market price**. Enter the least cWBTC you’ll accept after fees in **Minimum you receive**.
- **Desktop** — Check the live amount before choosing **Accept and hold**. It can differ from the fixed example.
- **Both** — If the price falls below the minimum, the order waits until the price recovers or the 30-minute funding window ends.
- **Phone** — To follow the price without placing an order, choose **Watch price → Watch this price**.

[Trade a ticket for CKB instead](E2E_GUIDE.md#4-complete-a-paid-ticket-trade)
