# Checks after the first trade

Use the same notebook and pen accounts from the [barter walkthrough](E2E_GUIDE.md). Record only what you personally observed. You can check a supporting feature while using it in that walkthrough.

| What to try | When and how to tell it worked |
| --- | --- |
| A new item name | On desktop, publish **Lenovo ThinkPad X1 Yoga** in your test room. On the phone, open that room and choose **Make an offer**. Tap the model beneath the empty field, then **Undo**. Open the down arrow and choose it again without typing. In a room with many names, **More room items** opens the next page. Typing **thinkpad** also finds the model. Check that another room only suggests it after someone publishes it there. |
| Another language | Type a name in the item field. When signed in with AI available, **Find names in other languages** looks up possible equivalents. Choose a suggestion or keep your wording. Only the typed item goes to the model. |
| Guest examples | Skip this if already checked. In **Laptop exchange**, add the repair shop’s offer to close the 60 CKB gap. In **Saturday at the hall**, add the friends’ eight admissions. The short flare appears only when a valid Fit forms. Practice participants cannot approve. [Laptop exchange](https://im-in-if-8lka.onrender.com/#rooms/exchange) |
| Draft ownership | In a room with open offers, expand **Browse offers and build a private draft** if shown. Use **Add**, then **Remove** in the **My draft** column. Both published offers stay in the room. An optional shared proposal lets each participant remove their own offer until agreement. |
| AI and drafts | **Desktop** — Open **Make an offer → Draft with AI**. Describe your exchange, select **Generate draft**, and check the quantities. Choose **Use these conditions** or close the draft to keep your original offer. |
| Counteroffer | **Desktop** — On a shared proposal, use **Find a way · AI** to suggest a change to the phone’s offer. Send the change. **Phone** — Open **My trades → Review counteroffer**. |
| Watch a price | **Phone** — Open the listing from desktop in **Menu → Currencies → Provider IFs**. Choose **Watch price → Watch this price**. Reopen it from **Your requests** to check the rate and after-fee amount. A watch moves no money. [Payment walkthrough](PAYMENT_E2E.md) |
| Return to a funded order | **Phone** — At **Waiting for the provider**, close the order. **Desktop** — Find it under **More → Currencies → Your requests**. **Phone** — Use the original browser to reopen the order. Compare the deposit reference in **Order details and receipts**. |
| Release a hold | **Phone** — Approve a small test order. **Desktop** — Leave it unaccepted. **Phone** — Choose **Cancel order → Confirm cancellation** if available, or wait for the 30-minute deadline. **Both** — Choose **Check exchange status**. Check for a released hold or a **Paid** refund and zero success fee. |
| Previously settled swap | Follow the [archived testnet swap](https://im-in-if-8lka.onrender.com/#currency-fits/af8f3f65-eaca-431a-ba0a-4bb3af952584). Refresh the completed Fit and check that the same three payment hashes return. Test cWBTC has no monetary value. The separate [native CKB rehearsal](evidence/FIBER_REHEARSAL.md) paid 1,210 test CKB gross and a 10 CKB fee. |
| Wallet sign-in | In the active account, open **Account → Wallet sign-in → Choose a wallet**. Try JoyID or UTXO Global on testnet. Sign the account-link message. In a fresh browser, use **Sign in with a linked wallet** and the same wallet. The original offers should return. Try the other wallet with the other account. Write down which real wallet prompts you personally completed. |
| Recovery and phone | If you use a recovery key, save and activate it privately first. Sign in on your phone with that key. Your posted offers, agreements and rooms should return. Unpublished drafts stay in their original browser. Try the board scroll, search focus, checkboxes and tap targets. You only need to revisit the relevant screen. |

For a separate [ticket test with an always-on wallet](WALLETS.md#receive-while-the-app-is-closed), use an independent Fiber wallet that stays online.

- **Phone** — Choose **You receive → Use an always-on Fiber wallet**. Attach its invoice and close the app.
- **Desktop** — Check the amount, pay once and check the original receipt.
- **Phone** — Verify the incoming receipt in the wallet that issued the invoice. Return to the saved trade and confirm handover.

The [December 14 checkout evidence](evidence/customer-checkout-20261214.json) contains five public-testnet hashes from the paid ticket and earlier currency Fit. Those historic transactions used the 10 CKB policy. For the new 1 CKB direct-order checkout, save the order reference and both payout hashes from your own run.

For each issue, record the screen, what you tried, what you expected and what happened. Keep invitations, recovery keys, wallet secrets and payment authorizations outside the report.
