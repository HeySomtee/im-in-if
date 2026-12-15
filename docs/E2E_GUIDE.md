# Manual E2E checklist

- Open [I’m In If](https://im-in-if-8lka.onrender.com) on both devices.
- **Desktop** — Buyer. **Phone** — Seller or currency provider.
- Use separate accounts and each wallet’s original browser.
- **Testing currencies?** [Start with channel balances](#check-the-four-channel-balances).
- **Channel pending?** [Go to Awaiting peer acceptance](#awaiting-peer-acceptance).

## 1. Get into each account

- [ ] Select **Join or sign in**.
- [ ] **New** — Enter a complete unused **Invitation code**. Select **Join with invitation**.
- [ ] **Returning** — Choose **Sign in with a linked wallet** or **Sign in with a recovery key**.
- [ ] **Signed in** — Open **My trades**. On phones, choose **Menu → My trades**.

## 2. Complete the free stationery trade

- [ ] **Desktop** — Open **Make an offer**. Under **I can give**, type `ntbk`.
- [ ] Select **notebook · Paper stationery**. Select **Undo** to restore `ntbk`.
- [ ] Give **3** `notebook`. Ask for **1** `pen`.
- [ ] Select **Choose a room → Create a room**. Give it a unique name.
- [ ] Select **Create room and review offer → Publish offer**.
- [ ] **Phone** — Find that room under **Menu → Trade rooms**. Select **Make an offer**.
- [ ] Give **1** `pen`. Ask for **3** `notebook`. Tap the suggested room names.
- [ ] Check **Matched to**. Select **Review offer → Publish offer**.
- [ ] **Both** — Choose **My trades → Review Fit → Approve exact transfers**.
- [ ] Exchange the items. Select **Confirm handover → Confirm my exchange is complete** on both devices.

**Done** — **My trades → History → Open trade** shows **Exchange complete**.

- **Older room item?** Use the down arrow or **More room items** in the item field.
- **Notebook offer says 2?** The owner chooses **My trades → Review change → Update my offer**.
- **Phone shortcut** — **Review decision** jumps to the approval.

## 3. Prepare wallets once for the paid checks

- [ ] **Desktop** — Choose **Connect wallet → UTXO Global Wallet**.
- [ ] **Phone** — Choose **Wallets → JoyID**.
- [ ] **Both** — Use CKB testnet. Approve your own wallet prompt.
- [ ] Open **In-app wallet** from the same menu. Select **Open wallet** or **Unlock wallet** if prompted.
- [ ] To fund, choose **Add funds**. Select the **Funding wallet**, currency and amount.
- [ ] Choose **Review transfer → Sign in my wallet**. Confirm in the external wallet.
- [ ] Return to **On-chain balances → Refresh balances**.
- **Peer offline?** Choose **Connect testnet peer**.

- **Sending?** Choose **Open a payment channel → Review channel funding**. Confirm the displayed amount.
- **Receiving?** Choose **Arrange incoming capacity** in checkout. Share the public details with the operator.
- Continue when the required direction shows enough ready capacity. [Wallet setup](WALLETS.md#fund-a-personal-payment-wallet)

## 4. Complete a paid ticket trade

- [ ] **Desktop** — Check **Can send** covers **20 CKB**.
- [ ] **Phone** — Check **Can receive** covers **10 CKB**.
- [ ] **Both** — Open the same room. Select **Make an offer**.
- [ ] **Desktop** — Give **20 CKB** for **1 test ticket**.
- [ ] **Phone** — Give **1 test ticket** for **10 CKB**.
- [ ] **Both** — Choose **Review offer → Publish offer**, then **My trades → Review Fit**.
- [ ] Verify **10 CKB payout + 10 CKB fee = 20 CKB total**.
- [ ] Select **Approve exact transfers** on each device.
- [ ] **Phone** — Select **Continue to payment → Use my in-app wallet → Receive in this browser**.
- [ ] Keep the phone wallet in front until the payment arrives.
- [ ] **Desktop** — Select **Continue to payment → Open my payment wallet**.
- [ ] Select **Review reservation → Reserve 10 CKB**. Skip if already **Reserved on Fiber**.
- [ ] Under **You pay**, select **Review payment → Pay 10 CKB**.
- [ ] **Both** — After delivery, select **Review completion → Confirm my exchange is complete**.

**Done** — **Payment proof verified** for **10 CKB** and **Collected by treasury** for **10 CKB**.

- **Resuming the earlier 11 CKB ticket?** Open **My trades → History → Open trade**.
- After its **10 CKB** reservation, the remaining payout is **1 CKB**.

## 5. Exchange CKB for test cWBTC

- **Desktop** spends **11 CKB total** for **0.000001 test cWBTC**.
- **Phone** gets **1 CKB**. The success fee is **10 CKB**.

### Check the four channel balances

- [ ] **Both** — Open the [in-app wallet](https://im-in-if-8lka.onrender.com/wallet) in your usual browser.
- [ ] Under **On-chain balances**, select **Refresh balances**.
- [ ] **Desktop · CKB** — Under **Fiber channels**, check **Can send** is at least **11**.
- [ ] **Desktop · cWBTC** — **Can receive** at least **0.000001**.
- [ ] **Phone · CKB** — **Can receive** at least **1**.
- [ ] **Phone · cWBTC** — **Can send** at least **0.000001**.

**One missing?** [Set up that channel](#if-a-channel-needs-funding). **All four ready?** Continue below.

### Agree on the price

- [ ] **Phone** — Find your CKB → cWBTC listing in **Menu → Currencies → Provider IFs**.
- [ ] **Desktop** — Open the same listing under **More → Currencies → Provider IFs**.
- [ ] **Desktop** — **Pay with** CKB. Enter **11** in **Total you pay**.
- [ ] **Desktop** — **Receive** CWBTC. Choose **Fixed amount**.
- [ ] **Desktop** — Enter **0.000001** in **Receive exactly**. Select **Send fixed offer**.
- [ ] **Phone** — Open the offer under **Currencies → Your requests**. Select **Accept fixed offer**.

### Approve the Fit

- [ ] **Desktop** — Select **Reserve for 30 minutes → Prepare a currency Fit**.
- [ ] **Desktop** — Select **Direct currency exchange → Prepare exact Fit**.
- [ ] **Both** — Open the agreement in **Currencies → Currency Fits**.
- [ ] **Both** — Tick the terms box. Select **Approve my exact terms**.

### Pay and finish

- [ ] **Both** — After both approvals, select **Go to payments**.
- [ ] Under **You receive**, select **Use my in-app wallet → Receive in this browser**.
- [ ] Keep the phone wallet in front during payment.
- [ ] **Desktop** — Under **Success fee**, select **Prepare fee reservation** if shown.
- [ ] Select **Review reservation → Reserve 10 CKB**. Wait for **Reserved on Fiber**.
- [ ] **Desktop** — Under **You pay**, select **Review payment → Pay 1 CKB**.
- [ ] **Phone** — Under **You pay**, select **Review payment**. Approve **0.000001 test cWBTC**.
- [ ] **Both** — Wait for **Payment proof verified** on **both** payouts.
- [ ] Select **Review completion → Confirm my exchange is complete** on both devices.

**Done** — **Your exchange is complete** and **Collected by treasury** for **10 CKB**.

### Awaiting peer acceptance

- [ ] **Both** — Open the [payment wallet](https://im-in-if-8lka.onrender.com/wallet) in your original browser. Select **cWBTC**.
- [ ] **Peer offline?** Choose **Connect testnet peer**. Keep the phone wallet visible during setup.
- [ ] Open **Review channel request**. Expand the row and select **Check with peer**, including when it says **Opening**.
- [ ] **Stalled request?** Choose **Clear stalled request**. [Open one replacement](#if-a-channel-needs-funding).
- [ ] **Peer has a channel?** Choose **Copy channel request**. Send it to the operator, labeled **Desktop** or **Phone**.
- [ ] **Opening after the check?** If the peer sees the channel, keep the wallet open for funding. If the peer has no match and the wallet keeps a funding record, choose **Copy channel request** for the operator.
- [ ] **Desktop** — Continue when **Can receive** shows at least **0.000001 cWBTC**.
- [ ] **Phone** — Continue when **Can send** shows at least **0.000001 cWBTC**.

### If a channel needs funding

- **Request pending?** Follow [Awaiting peer acceptance](#awaiting-peer-acceptance).
- **Phone needs tokens?** Choose **Receive on-chain → Copy my address → Get test cWBTC**.
- Claim to the phone’s copied address. Choose **Refresh balances** after confirmation.
- **Both** — Keep test CKB for a new channel’s reserve and network fee.
- Select **cWBTC → Open a payment channel** (or **Open another channel**).
- **Desktop** — Choose **Receive only → Review channel funding → Confirm receive-only channel**.
- **Phone** — Choose **Fund my side to send**. Enter **0.000001**.
- **Phone** — Select **Review channel funding → Commit 0.000001 cWBTC**.
- **Operator** — Accept both requests. Supply **0.000001 cWBTC incoming** on the desktop channel.
- **Phone needs CKB incoming?** Select **CKB → Set up receiving capacity → Copy receiving details**. Request **1 CKB**.
- **Desktop needs CKB outgoing?** Fund a CKB channel with **11 CKB** usable after reserves.
- **Multiple channels?** Under **Manage channels**, each payment must fit one channel, including the **10 CKB** reservation.

### If you get stuck

- **No listing?** On the phone, choose **Provider IFs → Your provider IF**.
- Accept **CKB**. Offer **CWBTC**. Enter available cWBTC and your provider fee.
- Select **Review provider IF → Publish provider IF**.
- **Wallet already open elsewhere?** Close the extra tab before opening the payment wallet from the agreement.
- **Receipt pending?** On the payer’s wallet, use **Check my payment receipt** on the original payment.
- **Quote says Released?** That quote closed without completing an exchange. Find receipts under **Currency Fits**.

## Recover a payment

- **Failed route** — On the original payout, select **Check payout route**.
- **Expired invoice** — Compare the hash under **Payment record** on both devices.
- **Buyer** — Verify the original payment failed. **Seller** — Verify the original invoice is unpaid.
- Only then select **Recover an expired payment → I checked that this invoice was unpaid** on both devices.
- **Seller** — Create the replacement invoice. **Buyer** — Review the replacement amount before paying.

- For an independent receiving node, follow [Receive while the app is closed](WALLETS.md#receive-while-the-app-is-closed).
- If you need help, report the device, step and status under the payment. [Extra checks](E2E_DETAILS.md)
