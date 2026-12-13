# Test a trade from offer to receipt

**Already in step 3?** If both the notebook and pen offers are posted, go straight to [step 3](#3-review-and-approve). Use the accounts that posted them. Your progress and earlier example checks still count. If the barter already passed, start with [the paid trade](#4-run-one-paid-fit-with-your-own-wallets), then [the currency exchange](#5-try-a-fresh-currency-exchange).

## 1. Post the notebooks

In the notebook owner’s browser, open **Make an offer**. Under **I can give**, enter `notebooks` and **3**. Under **I want in return**, enter `pen` and **1**. Choose **Choose a room**, then select your room. For a new room, choose **Create a room**, enter its name and choose **Create room and review offer**. Choose **Publish offer** on the review screen. [Make an offer](https://im-in-if-8lka.onrender.com/#new-if)

If prompted to join, enter the unused code in **Invitation code** and choose **Join with invitation**. An existing participant can sign into their account. The private access details for the testing PC are in `scratch/render-access/owner-access.txt` in the Desktop project.

## 2. Post the pen

In a second browser, use the pen owner’s account. If you need the prepared test person, open **Account → Sign in with a recovery key**, enter the **Payer / requester** recovery key, tick **Switch this browser to the recovered account** and choose **Sign in with recovery key**. A second browser lets one tester play two people. [Account](https://im-in-if-8lka.onrender.com/#account)

Open **Trade rooms**. On a phone, it’s under **Menu**. Search for the room by name and open it. Choose **Make an offer**. Give **1** `pen` and ask for **3** `notebooks`. Choose **Review offer**, then **Publish offer**. [Trade rooms](https://im-in-if-8lka.onrender.com/#rooms)

## 3. Review and approve

1. **Notebook owner** — open your room or **My trades**. If your existing offer is for **two** and you want to give three, choose **Offer 3 notebooks**. That updates your published offer and opens **Review this Fit.** If you already offered three, choose **Review Fit**. [My trades](https://im-in-if-8lka.onrender.com/#me)
2. **Pen owner** — in your own account, the room and **My trades** now show **Your trade is ready to review**. Choose **Review Fit**. If you were away, the same action is waiting when you return. On a phone, choose **Menu → My trades**.
3. **Both people** — read the transfers. Three notebooks go to the pen owner and one pen goes to the notebook owner. Each person chooses **Approve these exact transfers** once in their own account. The first approval shows as **Approved** beside that offer. After the second, both open review screens show **Trade agreement**. Later, use **My trades → Agreements → View agreement** to return.

After handing over the agreed items, each person chooses **Confirm my exchange is complete**. A goods-only Fit has a zero protocol fee.

## 4. Run one paid Fit with your own wallets

Open **Wallets** on the instance you are testing and look for **My personal payment wallet** before funding anything. That control identifies the customer-checkout release. If you are still on the older hosted release, keep your completed steps and use [the archived swap](#6-inspect-the-previously-settled-currency-swap) until the new release is available.

Use two admitted accounts in **separate browser profiles**. Keep both payment-wallet tabs open during the test. For a small rehearsal, the buyer offers **20 test CKB** for one `test ticket` and the seller offers one `test ticket` for **10 test CKB net**. Use a room and item name the two testers recognize.

1. **Both people** open **Wallets → My personal payment wallet**. Choose **Create wallet** on first use or **Unlock wallet** on return. Save the payment-wallet passphrase privately. The app account recovery key restores your offers and account; the channel state lives in this browser. [Personal payment wallet](https://im-in-if-8lka.onrender.com/wallet)
2. **Check liquidity before posting.** The buyer needs at least 20 spendable test CKB in a ready Fiber channel. The seller needs 10 CKB of incoming room on a route, and the treasury needs a route for the 10 CKB hold. If you need test CKB first, use your public testnet address at the [Nervos faucet](https://faucet.nervos.org/). For JoyID or UTXO Global, follow the [one-time funding and channel steps](WALLETS.md#fund-a-personal-payment-wallet). If the channel is pending, choose **Copy channel request** in your wallet and send it to the pilot operator. The operator uses the [channel list, review and accept commands](HOSTING.md#provide-receiving-liquidity-for-a-participant). Check the usable balance on each side of the channel after reserves. Once funded, choose **Lock wallet** before returning to the app so checkout can open this wallet with the correct Fit.
3. **Both people** publish their offers in the same room as in steps 1–2, choose **My trades → Review Fit** and read the split. Expect **20 CKB gross**, **10 CKB success fee**, **10 CKB net to the seller**. Each chooses **Approve these exact transfers**. After the second approval, scroll below **Recorded transfers** to **Settle from your wallet** and choose **Open my payment wallet**.
4. **Buyer** unlocks the payment wallet. Under **Success fee**, choose **Review reservation → Reserve 10 CKB**. Wait for **Reserved on Fiber**. Bring the seller’s unlocked wallet tab into view so it can prepare the receiving invoice automatically. If it asks you to retry, choose **Create my receiving invoice**.
5. **Buyer** finds **You pay** and chooses **Review payment → Pay 10 CKB**. Keep the wallet open while it checks the receipt. **Check my payment receipt** also refreshes it. Expect **Payment proof verified** on the payout. Each person chooses **Confirm my exchange is complete** after checking their side of the rehearsal.
6. **Both people** choose **Back to my Fit** from their wallet, or **My trades → Agreements → View agreement** from the app. Scroll below **Recorded transfers** to **Exchange receipt**. Expect **Collected by treasury** for the fee, and a distinct hash under each **Payment record**. The buyer supplied a total of 20. The seller kept 10. The second confirmation lets the treasury collect the 10 already reserved. A seller asking for **1,200 net** would need **1,210 gross** under the same rule.

**If funds or a route are unavailable**, stop at the first unavailable action. Keep the hash if the wallet already submitted a payment. A pending payment can settle after a refresh. The [archived swap](#6-inspect-the-previously-settled-currency-swap) is available for a read-only test while liquidity is arranged.

## 5. Try a fresh currency exchange

First arrange a real provider with the configured output token and a ready route. For example, the requester spends test CKB and the provider sends official test cWBTC. Both wallets need outgoing capacity in the asset they pay and incoming capacity for the asset they receive. The provider’s published limit only controls how much others can reserve. The official [cWBTC testnet tutorial](https://www.fiber.world/docs/build/cwbtc-payment) links the test token faucet and explains how much CKB its channel needs for cells and fees.

1. **Provider** opens **Currencies → Provider IFs → Your provider IF**. Choose CKB as an accepted input and test cWBTC as an output. Enter the amount you can release, set your fee from 0% to 5%, then choose **Review provider IF → Publish provider IF**. On a phone, **Currencies** is under **Menu**.
2. **Requester** opens the provider from **Currencies → Provider IFs**. Enter your CKB input, choose the test cWBTC output and select **Review a quote**. Check the live rate, expiry, provider fee and minimum you will receive. Tick the capacity confirmation and choose **Reserve this capacity → Prepare a currency Fit → Direct currency exchange → Prepare exact Fit**.
3. **Both people** open **Currencies → Currency Fits** and select the pending trade. Review the assets, amounts and split, tick the approval box, then select **Approve my exact terms**. After the second approval choose **Go to payments → Open my payment wallet**.
4. Both recipients keep their payment wallets unlocked so the receiving invoices can be prepared. **The CKB contributor** reserves the success fee as in section 4. Each payer reviews and pays their own outgoing leg. The requester sends the net CKB to the provider, and the provider sends their own test cWBTC to the requester. Check each payout receipt, then each person chooses **Confirm my exchange is complete**.
5. Return to the currency Fit and let its receipt check update the provider’s inventory. The exchanged output should count against the provider’s inventory exactly once. Open **View receipts** and match the currency, amount and hash of each payment to its approved terms.

If the exchanger has no test tokens, try the quote and reservation while they are available. Leave the trade at that stage or release the capacity before approval. The dated exchange below supplies genuine footage of a funded swap.

## 6. Inspect the previously settled currency swap

Use the browser signed in as the prepared **Payer / requester**. If you used a different pen owner, follow the recovery sign-in in [step 2](#2-post-the-pen) in a separate browser. Open **Menu** on a phone or **More** on desktop, then **Currencies → Currency Fits**. Open the **CKB to CWBTC** trade and choose **View receipts**. [Open the saved Fit directly](https://im-in-if-8lka.onrender.com/#currency-fits/af8f3f65-eaca-431a-ba0a-4bb3af952584)

Expand all three **Verified receipt** entries. The requester received **0.00000321 test cWBTC**. The provider received **110 test CKB** and later paid **10 test CKB** to the treasury, keeping **100**. Each receipt should show **Success / Paid** and its own payment hash.

These December 10 payments used operator-funded Fiber testnet wallets. Opening this Fit reads its historical receipts. The new checkout in step 4 uses the buyer’s funds and a treasury reservation. [Optional wallet and phone checks](E2E_DETAILS.md)
