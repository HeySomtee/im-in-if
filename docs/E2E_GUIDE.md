# One simple test pass

[Open the app](https://im-in-if-8lka.onrender.com). Use two browser profiles so you can act as two people. Keep your existing accounts and completed checks. **Already at step 3? Continue there.**

## Find your wallets

- **Connect UTXO Global:** at the top of the app, choose **Connect wallet → UTXO Global Wallet**, then approve in the extension. On a phone, choose **Wallets → UTXO Global Wallet**. Set the extension to **CKB testnet**. JoyID is in the same list.
- **In-app wallet:** it is prepared automatically when you join or sign in. Open **Connect wallet → In-app wallet**, or **your shortened address → In-app wallet** once connected. On a phone, use **Wallets → In-app wallet**. [Open it directly](https://im-in-if-8lka.onrender.com/wallet). There is no Create wallet step. Older wallets still ask for their original passphrase.
- **Add test funds:** in the in-app wallet choose **Add funds**. Select UTXO Global under **Funding wallet**, enter an amount, then **Review transfer → Sign in my wallet**. Approve in the extension.
- **Check refresh:** return to the app and refresh. Your account should stay signed in. An authorized external wallet should restore its balance and shortened address. The copy icon copies the full address.

Connecting shares an address; adding funds is a separate transfer you approve. Before paid tests, complete the one-time [payment channel setup](WALLETS.md#fund-a-personal-payment-wallet). Keep this browser profile while it holds funds or open channels.

## 1. Post the notebooks

**Person A:** choose [**Make an offer**](https://im-in-if-8lka.onrender.com/#new-if). Give **3 notebooks** and ask for **1 pen**. Choose **Choose a room**, select your room, then **Publish offer**. For a new room, use **Create a room → Create room and review offer → Publish offer**.

If asked to join, enter your invitation under **Invitation code → Join with invitation**. Returning users open **Account → Sign in with a recovery key** or **Sign in with a linked wallet**. Private test access details are in `scratch/render-access/owner-access.txt` in the Desktop project.

## 2. Post the pen

**Person B, in the other browser profile:** open **Trade rooms**, find the same room, then **Make an offer**. Give **1 pen** and ask for **3 notebooks**. Choose **Review offer → Publish offer**.

On a phone, **Trade rooms** and **My trades** are under **Menu**.

## 3. Review and approve

1. **Both people:** open **My trades → Review Fit**. It also appears in your room.
2. Check that **3 notebooks** go one way and **1 pen** goes the other. Each chooses **Approve these exact transfers**.
3. After the second approval, both screens should show **Trade agreement**.
4. After exchanging the items, each chooses **Confirm my exchange is complete**. Expect **no fee**.

If your existing notebook offer still says **2**, choose **Offer 3 notebooks** in your room first. Later, reopen the result through **My trades → Agreements → View agreement**.

## 4. Run one paid Fit with your own wallets

**Before starting:** the buyer needs **20 test CKB available in a ready payment channel**. The seller needs receiving capacity. [One-time funding help](WALLETS.md#fund-a-personal-payment-wallet)

If the wallet is still negotiating, open **Requested channel → Clear stalled request**. If it clears, follow the funding steps with 500 test CKB and wait for a ready channel before returning to checkout.

1. Publish matching offers in one room: buyer gives **20 CKB** for **1 test ticket**; seller gives **1 test ticket** for **10 CKB**.
2. **Both:** **My trades → Review Fit → Approve these exact transfers**. Expect **20 gross − 10 fee = 10 to the seller**.
3. On the agreement, scroll to **Settle from your wallet → Open my payment wallet**. Keep both wallet tabs open. New wallets open automatically; older ones need **Unlock wallet**.
4. **Buyer:** **Review reservation → Reserve 10 CKB**. Wait for **Reserved on Fiber**. Under **You pay**, choose **Review payment → Pay 10 CKB**.
5. Expect **Payment proof verified**. Both choose **Confirm my exchange is complete**.
6. Choose **Back to my Fit**, then find **Exchange receipt**. Expect **Collected by treasury**, a payout record and a separate fee record.

Use **Check my payment receipt** to read the original payment’s Fiber status. If it is pending, keep both payment wallets open and check the same receipt. If Fiber reports a failure, read the reason above the payment list before retrying. If the wallet is already open elsewhere, return to that tab and choose **Close wallet** (older wallets use **Lock wallet**), then reopen from the Fit.

## 5. Try a fresh currency exchange

Both people need funded channels in the assets they send. Use configured **test CKB / test cWBTC**.

1. **Provider:** **More → Currencies → Provider IFs → Your provider IF**. Choose input/output currencies, capacity and fee. Select **Review provider IF → Publish provider IF**.
2. **Requester:** open that provider, enter an amount, then **Review a quote**. Check the terms, tick the confirmation, then **Reserve this capacity → Prepare a currency Fit → Direct currency exchange → Prepare exact Fit**.
3. **Both:** **Currencies → Currency Fits**, open the trade, tick the terms confirmation, then **Approve my exact terms → Go to payments → Open my payment wallet**.
4. Reserve the CKB success fee as above. Each pays their outgoing currency and checks its receipt. Both confirm completion.
5. Return to the currency Fit and choose **View receipts**. Check **both currencies** and the **collected fee**.

On a phone, use **Menu** instead of **More**. Missing tokens or a route blocks this test; a quote alone is not a completed swap.

## 6. Inspect the previously settled currency swap

Optional, read-only. In the prepared **Payer / requester** account, [open the saved currency Fit](https://im-in-if-8lka.onrender.com/#currency-fits/af8f3f65-eaca-431a-ba0a-4bb3af952584) and choose **View receipts**. Its old receipts came from operator-funded wallets. They do not prove your fresh payment test.

## Send corrections

Send the page, button pressed, what happened and what you expected. A screenshot helps. [Extra checks](E2E_DETAILS.md) are optional; do not restart tests that already passed.
