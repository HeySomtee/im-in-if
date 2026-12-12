# Try one real trade

**Already in step 3?** If both the notebook and pen offers are posted, go straight to [step 3](#3-review-and-approve). Use the accounts that posted them. Your progress and earlier example checks still count.

## 1. Post the notebooks

In the notebook owner’s browser, open **Make an offer**. Under **I can give**, enter `notebooks` and **3**. Under **I want in return**, enter `pen` and **1**. Choose **Choose a room**, then select your room. For a new room, choose **Create a room**, enter its name and choose **Create room and review offer**. Choose **Publish offer** on the review screen. [Make an offer](https://im-in-if-8lka.onrender.com/#new-if)

If prompted to join, enter the unused code in **Invitation code** and choose **Join with invitation**. An existing participant can sign into their account. The private access details for the testing PC are in `scratch/render-access/owner-access.txt` in the Desktop project.

## 2. Post the pen

In a second browser, use the pen owner’s account. If you need the prepared test person, open **Account → Sign in with a recovery key**, enter the **Payer / requester** recovery key, tick **Switch this browser to the recovered account** and choose **Sign in with recovery key**. A second browser lets one tester play two people. [Account](https://im-in-if-8lka.onrender.com/#account)

Open **Trade rooms**. On a phone, it’s under **Menu**. Search for the room by name and open it. Choose **Make an offer**. Give **1** `pen` and ask for **3** `notebooks`. Choose **Review offer**, then **Publish offer**. [Trade rooms](https://im-in-if-8lka.onrender.com/#rooms)

## 3. Review and approve

1. **Notebook owner** — open your room or **My trades**. If your existing offer is for **two** and you want to give three, choose **Offer 3 notebooks**. That updates your published offer and opens **Review this Fit.** If you already offered three, choose **Review Fit**. [My trades](https://im-in-if-8lka.onrender.com/#me)
2. **Pen owner** — in your own account, the room and **My trades** now show **Your trade is ready to review**. Choose **Review Fit**. If you were away, the same action is waiting when you return. On a phone, choose **Menu → My trades**.
3. **Both people** — read the transfers. Three notebooks go to the pen owner and one pen goes to the notebook owner. Each person chooses **Approve these exact transfers** once in their own account. The first approval shows as **Approved** beside that offer. After the second, both open review screens show **Trade agreement**. Later, use **My trades → View agreement** to return.

That completes the barter test. A goods-only Fit has a zero protocol fee.

## 4. Inspect the previously settled currency swap

Use the browser signed in as the prepared **Payer / requester**. If you used a different pen owner, follow the recovery sign-in in [step 2](#2-post-the-pen) in a separate browser. Open **Menu** on a phone or **More** on desktop, then **Currencies → Currency Fits**. Open the **CKB to CWBTC** trade and choose **View receipts**. [Open the saved Fit directly](https://im-in-if-8lka.onrender.com/#currency-fits/af8f3f65-eaca-431a-ba0a-4bb3af952584)

Expand all three **Verified receipt** entries. The requester received **0.00000321 test cWBTC**. The provider received **110 test CKB** and later paid **10 test CKB** to the treasury, keeping **100**. Each receipt should show **Success / Paid** and its own payment hash.

These are that demo account’s December 10 payments from pre-funded Fiber testnet nodes. Opening the page reads their history. JoyID and UTXO Global can prove account ownership. Funding a channel from your personal wallet is still unimplemented. [Optional wallet and phone checks](E2E_DETAILS.md)
