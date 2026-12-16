# Manual E2E checklist

**Already finished barter?** Start the [four-step payment test](PAYMENT_E2E.md). Desktop lists cWBTC. Phone pays CKB.

For a ticket sold for CKB, [start at the paid ticket](#4-complete-a-paid-ticket-trade). For your first visit, [open the app](https://im-in-if-8lka.onrender.com) on both devices and follow steps 1 and 2.

## 1. Get into each account

- [ ] **Both** — Use a different account on each device. If signed out, select **Join or sign in**.
- [ ] **Both** — For a new account, enter an unused **Invitation code**. Select **Join with invitation**.
- [ ] **Both** — For an existing account, choose **Sign in with a linked wallet** or **Sign in with a recovery key**.
- [ ] **Desktop** — Open **My trades**.
- [ ] **Phone** — Tap **Menu → My trades**.

## 2. Complete the free stationery trade

- [ ] **Desktop** — Open **Make an offer**. Type new names directly. The room list starts empty.
- [ ] **Desktop** — Give **3** `notebook`. Ask for **1** `pen`.
- [ ] **Desktop** — Select **Choose a room → Create a room**. Give it a unique name.
- [ ] **Desktop** — Select **Create room and review offer → Publish offer**.
- [ ] **Phone** — Find that room under **Menu → Trade rooms**. Select **Make an offer**.
- [ ] **Phone** — Give **1** `pen`. Ask for **3** `notebook`. Select each name under **In this room**.
- [ ] **Phone** — Check the item selections. Tap **Review offer → Publish offer**.
- [ ] **Both** — Choose **My trades → Review Fit → Approve exact transfers**.
- [ ] **Both** — Exchange the items. Under **Item handover**, select **Confirm my exchange is complete**.

**Done** — **My trades → History → Open trade** shows **Exchange complete**.

- **Older room item?** Use the down arrow or **More room items** in the item field.
- **Notebook offer says 2?** On desktop, choose **My trades → Review change → Update my offer**.
- **Phone shortcut** — **Review decision** jumps to the approval.

## 3. Prepare wallets once for the paid checks

- [ ] **Both** — Use your original browsers and a separate account on each device.
- [ ] **Desktop** — Choose **Connect wallet → UTXO Global Wallet** on CKB testnet.
- [ ] **Phone** — Choose **Wallets → JoyID** on CKB testnet.
- [ ] **Both** — Choose **In-app wallet → Open wallet** or **Unlock wallet**.
- [ ] **Both** — If disconnected, choose **Connect testnet peer**.
- [ ] **Both** — Check **Assets → Can send / Can receive** for the test you’re running.

If a device needs a deposit, choose **Add funds**, select **Funding wallet**, then enter the currency and amount. Choose **Review transfer → Sign in my wallet**. Confirm on that device. Check **Assets → Refresh balances**. [Channel help](#if-a-channel-needs-funding)

## 4. Complete a paid ticket trade

For this ticket, **Desktop pays 11 CKB**. **Phone receives 10 CKB**. The success fee is **1 CKB**.

- [ ] **Both** — Open the same room in **Trade rooms → Make an offer**.
- [ ] **Desktop** — Under **I can give**, select **CKB** in **Currencies**. Enter **10** before the fee. Check **Maximum total** is **11 CKB**.
- [ ] **Desktop** — Ask for **1 test ticket**. Choose **Review offer → Publish offer**.
- [ ] **Phone** — Select **test ticket** from **In this room** and give **1**. Ask for **10 CKB** net. Tap **Review offer → Publish offer**.
- [ ] **Both** — Open **My trades → Review Fit**. Check the **10 CKB** payout and **1 CKB** fee. Choose **Approve exact transfers**.
- [ ] **Phone** — Open **Review payments → You receive → Use my in-app wallet → Receive in this browser**. Keep the wallet online.
- [ ] **Desktop** — Choose **Review payments → Open my payment wallet**.
- [ ] **Desktop** — Under **Success fee**, choose **Prepare fee reservation** if shown. Choose **Review reservation → Reserve 1 CKB**.
- [ ] **Desktop** — Wait for **Reserved on Fiber**. Under **You pay**, choose **Review payment → Pay 10 CKB**.
- [ ] **Both** — Check **Payment proof verified** for **10 CKB**. Hand over the ticket.
- [ ] **Both** — Select **Review completion → Confirm my exchange is complete**.
- [ ] **Both** — Under **View receipts** in the Fit, check **Collected by treasury** shows **1 CKB**.

To resume, choose **My trades → Continue trade**. Find completed trades under **My trades → History → Open trade**. Older agreements can show a **10 CKB** fee and **1 CKB** payout. Use the amounts saved on that agreement.

## 5. Exchange CKB for test cWBTC

In this test, **Phone pays 2 CKB** and **Desktop sends 0.000001 cWBTC**. Use the [payment checklist](PAYMENT_E2E.md) for exact buttons, channel balances and market orders.

- **Desktop** — List the cWBTC.
- **Phone** — Open that listing and approve the 2 CKB hold.
- **Desktop** — Open **More → Currencies → Requests → Incoming orders → Open order** and accept.
- **Both** — At **Exchange complete**, open **Order details and receipts**. Check the two **Paid** rows.

### Optional · use an exchange in a room trade

- Choose **Room Fit** if the exchange fills a missing part of a room proposal.
- Reserve the terms, select the room opening and have each participant approve the Fit.
- Open its payments. After the trade, choose **Review completion** for handover.
- Find past room currency exchanges under **Currencies → Currency Fits**. Each keeps its approved amounts. [Archived swap and receipt checks](E2E_DETAILS.md)

### Awaiting peer acceptance

Give the public request ID in **Channel request details** to the pilot operator. The peer must accept the request and supply enough of the receiving asset. Leave the wallet online while its funding transaction is negotiated. Return to the same wallet and order to check progress.

If the wallet instead lists an older request under **Review channel request**, expand the matching asset and choose **Check with peer**. For an uncertain or funded request, choose **Copy channel request** for the operator. **Clear stalled request** appears only when the wallet can safely clear an unsigned request.

### If a channel needs funding

- **Desktop needs test cWBTC to send?** Open the payment wallet. Choose **Receive on-chain → Copy my address → Get test cWBTC**. Claim to that address. Check **Assets → Refresh balances** after confirmation.
- **Wallet needs to receive?** The peer supplies that asset on its side of the channel. A participant opening a channel still needs test CKB for the cell reserve and network fee, even when contributing zero tokens. For the ticket trade, the phone needs **10 CKB** of incoming capacity.
- **Direct order reports no route?** The wallet checks the exact invoice on existing channels first, including routes through another peer. You can retry the same order. For a new direct channel, review **Direct channel setup** and its currency, amount, CKB reserve limit and maximum network fee. Select **Approve channel setup** only if you want to commit the displayed funds. If the app reports that testnet escrow is unavailable, the pilot operator must restore it before the exchange can settle.
- **Setting up before the test?** In **Fiber channels**, choose **Set capacity target**. Choose the asset, direction and desired amount, then **Check required capacity**. Review the limits and choose **Approve channel setup**. A funded, authorized peer is needed for new incoming liquidity. [Operator procedure](HOSTING.md#provide-receiving-liquidity-for-a-participant)

### If you get stuck

- **Missing listing?** On desktop, publish the listing in [step 1](PAYMENT_E2E.md#1-desktop--list-the-cwbtc).
- **Opening, pending or split across routes?** Give the operator your public channel or request reference. The operator needs an authorized budget and inventory for the exact currency and direction. A displayed request does not guarantee that the money can travel yet. [Wallet guide](WALLETS.md)
- **Wallet already open elsewhere?** Return to the original wallet tab or close the duplicate. Use the same account and original browser profile. Account sign-in on a different phone restores the trade list, but its browser wallet has different channel state.
- **Order status unknown?** Reopen **Currencies → Requests → Open order → Check exchange status**. For a room trade, open the original payment wallet and select **Check my payment receipt** on the payout.

## Recover a payment

For the **ticket in step 4**, follow these checks. For a currency order, use [order recovery](PAYMENT_E2E.md#if-you-leave-or-get-stuck).

- **Desktop** — If routing fails, select **Check payout route** on the original payment.
- **Both** — If the invoice expired, compare the hash under **Payment record**.
- **Desktop** — Verify the original payment failed.
- **Phone** — Verify that same invoice is unpaid.
- **Both** — Only after both checks, select **Recover an expired payment → I checked that this invoice was unpaid**.
- **Phone** — Create the replacement invoice.
- **Desktop** — Review the replacement amount before paying.

- For an independent receiving node, follow [Receive while the app is closed](WALLETS.md#receive-while-the-app-is-closed).
- If you need help, report the device, step and status under the payment. [Extra checks](E2E_DETAILS.md)
