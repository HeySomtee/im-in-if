# Manual E2E checklist

**Finished the free trade? Start the [currency payment walkthrough](PAYMENT_E2E.md).** On desktop choose **More → Currencies → Provider IFs**. On the provider’s phone choose **Menu → Currencies → Provider IFs**. You can use the same two accounts.

For a ticket sold for CKB, [start at the paid ticket](#4-complete-a-paid-ticket-trade). For your first visit, [open the app](https://im-in-if-8lka.onrender.com) on both devices and follow steps 1 and 2.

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

1. Use a separate account in each original browser. On desktop choose **Connect wallet → UTXO Global Wallet**. On the phone choose **Wallets → JoyID**. Approve the connection on CKB testnet.
2. Choose **In-app wallet** and select **Open wallet** or **Unlock wallet** if prompted. Signing in does not transfer funds. The in-app wallet sends and receives the Fiber payments.
3. If the wallet needs funds, select **Add funds**, choose your **Funding wallet**, asset and amount, then **Review transfer → Sign in my wallet**. Confirm in your external wallet. In **On-chain balances**, select **Refresh balances** to check the deposit.
4. If the peer is offline, use **Connect testnet peer**. During checkout the app compares the order against the amounts you can already send and receive. [If a channel needs funding](#if-a-channel-needs-funding)

## 4. Complete a paid ticket trade

Use this test for a ticket costing **10 CKB**. The buyer authorizes **11 CKB** total, including the **1 CKB success fee**. The seller needs to be able to **receive 10 CKB** and sends the ticket by hand.

1. **Both** — Pick the same room in **Trade rooms** and choose **Make an offer**. Desktop gives **11 CKB** for **1 test ticket**. Phone gives **1 test ticket** for **10 CKB**. Use the suggested room item on the second offer. Each chooses **Review offer → Publish offer**.
2. **Both** — Open **My trades → Review Fit**. Verify the seller gets **10 CKB** and the fee is **1 CKB**. Choose **Approve exact transfers**. To reopen the agreement, use **My trades → Continue trade**.
3. **Phone** — In the agreement, choose **Review payments**. Under **You receive**, choose **Use my in-app wallet → Receive in this browser**. Keep the receiving wallet online while the buyer pays. An independent always-on Fiber wallet can also receive while you are away. [Receiving options](WALLETS.md#receive-while-the-app-is-closed)
4. **Desktop** — Choose **Review payments → Open my payment wallet**. Under **Success fee**, choose **Prepare fee reservation** if shown, then **Review reservation → Reserve 1 CKB**. When it shows **Reserved on Fiber**, go to **You pay → Review payment → Pay 10 CKB**.
5. **Both** — Check **Payment proof verified** for the seller’s 10 CKB. After the ticket changes hands, each chooses **Review completion → Confirm my exchange is complete**. Under **View receipts**, the success fee should say **Collected by treasury** for **1 CKB**.

**Already have the older 11 CKB ticket?** Reopen the original trade. That agreement pays **1 CKB** to the seller and reserved **10 CKB** for the fee. Its approved amounts stay with it. Completed trades appear in **My trades → History → Open trade**.

## 5. Exchange CKB for test cWBTC

Follow [Test a currency payment](PAYMENT_E2E.md) for a standalone exchange between two wallets. It uses a new order with a 1 CKB success fee and one wallet approval per person.

### Check the four channel balances

The [payment walkthrough](PAYMENT_E2E.md#4-both--check-what-arrived) lists each wallet’s send and receive amounts. **On-chain balances** shows deposits. **Fiber channels → Can send / Can receive** shows the usable payment capacity for the selected asset. Each individual payment needs one route that can carry its full amount.

### Agree on the price

For a standalone exchange choose **Currency exchange → Fixed amount** for an agreed payout, or **Market price** for a net minimum. **Watch price** follows a price without authorizing a payment. A saved quote marked **Released** shows its original estimate. To inspect a previously completed currency Fit, use **Currencies → Currency Fits**.

### Approve the Fit

Choose **Complete a room Fit** only when the currency conversion supplies something missing from a room proposal. Reserve the eligible terms, select the opening for that room, and have the participants approve the resulting Fit. Continue to its payments and handover. Existing currency Fits and their payment receipts remain available under **Currencies → Currency Fits**.

### Pay and finish

A direct currency order completes when Fiber verifies both payouts. Open **Order details and receipts**. Older currency Fits use **Review completion** for handover and keep the fee and payment amounts originally approved. [Archived swap and receipt checks](E2E_DETAILS.md)

### Awaiting peer acceptance

Give the public request ID in **Channel request details** to the pilot operator. The peer must accept the request and supply enough of the receiving asset. Leave the wallet online while its funding transaction is negotiated. Return to the same wallet and order to check progress.

If the wallet instead lists an older request under **Review channel request**, expand the matching asset and choose **Check with peer**. For an uncertain or funded request, choose **Copy channel request** for the operator. **Clear stalled request** appears only when the wallet can safely clear an unsigned request.

### If a channel needs funding

- **Phone needs test cWBTC to send?** Open the payment wallet. Choose **Receive on-chain → Copy my address → Get test cWBTC**. Claim to that address. Check **On-chain balances → Refresh balances** after confirmation.
- **Wallet needs to receive?** The peer supplies that asset on its side of the channel. A participant opening a channel still needs test CKB for the cell reserve and network fee, even when contributing zero tokens. The phone selling a ticket only needs CKB receiving capacity for that trade.
- **Direct order reports no route?** The wallet checks the exact invoice on existing channels first, including routes through another peer. You can retry the same order. For a new direct channel, review **Direct channel setup** and its currency, amount, CKB reserve limit and maximum network fee. Select **Approve channel setup** only if you want to commit the displayed funds. If the app reports that testnet escrow is unavailable, the pilot operator must restore it before the exchange can settle.
- **Setting up before the test?** In **Fiber channels**, choose **Set capacity target**. Choose the asset, direction and desired amount, then **Check required capacity**. Review the limits and choose **Approve channel setup**. A funded, authorized peer is needed for new incoming liquidity. [Operator procedure](HOSTING.md#provide-receiving-liquidity-for-a-participant)

### If you get stuck

- **No provider listing?** Publish it from the phone as described in the [first payment step](PAYMENT_E2E.md#1-phone--offer-the-test-currency).
- **Opening, pending or split across routes?** Give the operator your public channel or request reference. The operator needs an authorized budget and inventory for the exact currency and direction. A displayed request does not guarantee that the money can travel yet. [Wallet guide](WALLETS.md)
- **Wallet already open elsewhere?** Return to the original wallet tab or close the duplicate. Use the same account and original browser profile. Account sign-in on a different phone restores the trade list, but its browser wallet has different channel state.
- **Order status unknown?** Reopen **Currencies → Your requests → Open order → Check exchange status**. For a room trade, open the original payment wallet and select **Check my payment receipt** on the payout.

## Recover a payment

- **Failed route** — On the original payout, select **Check payout route**.
- **Expired invoice** — Compare the hash under **Payment record** on both devices.
- **Buyer** — Verify the original payment failed. **Seller** — Verify the original invoice is unpaid.
- Only then select **Recover an expired payment → I checked that this invoice was unpaid** on both devices.
- **Seller** — Create the replacement invoice. **Buyer** — Review the replacement amount before paying.

- For an independent receiving node, follow [Receive while the app is closed](WALLETS.md#receive-while-the-app-is-closed).
- If you need help, report the device, step and status under the payment. [Extra checks](E2E_DETAILS.md)
