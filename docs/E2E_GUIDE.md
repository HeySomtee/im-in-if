# I’m In If — simple E2E guide

[Open the app](https://im-in-if-8lka.onrender.com). Do the main journey once on desktop, then the short phone check. Mark each section **Pass / Issue / Blocked**. Collect corrections in one list; continue past blocked steps where possible.

## 1. Try the examples as a guest

Start in one browser. You can browse and connect the example offers immediately. Account setup comes in step 2.

- [ ] Watch the opening. Try Replay, Skip and Escape. The logo should settle into the header.
- [ ] Open **Rooms**, search for **Laptop exchange**, clear the search and check the input keeps focus. Open the room. Select **Reset example** to see the starting proposal. With **Repair shop · spare dock** selected, choose **Connect to proposal**. The 60 CKB gap should become **Fit ready to review**. [Open Laptop exchange](https://im-in-if-8lka.onrender.com/#rooms/exchange)
- [ ] Use Back and open **Saturday at the hall**. Connect **Friends · final 8 admissions** to complete that Fit. A partial connection shows what is missing. Completing the example gives the short flare when motion is enabled. Approval stays disabled for example participants.

## Before step 2, set up the two sides of the trade

A and B are the two people you play in this test. A offers notebooks and B offers a pen. Use separate browsers (for example, Chrome for A and Edge for B) or separate browser profiles. Ordinary tabs share the same account.

1. **A, the notebook owner.** Open **Account access**. If you see **Participant access active**, continue. If you joined before on another device, use **Return to your account**. If you're new, enter the unused invitation from your private `scratch/render-access/owner-access.txt` file and choose **Join release**. [Open Account access](https://im-in-if-8lka.onrender.com/#account)
2. **B, the pen owner.** In the second browser, open the same Account access page. Under **Return to your account**, enter the **Payer / requester** recovery key from that private file, tick **Switch to the recovered account** and choose **Sign in with recovery key**. This restores the prepared tester whose saved receipts you'll inspect in step 4.

Before posting, check that **Participant access active** appears in both browsers. On this hosted testnet release, the invitation unlocks posting and approvals for an account. Wallet sign-in brings you back to that account on another browser. You can link your wallet now or follow step 5 later. Keep invitation codes and recovery keys out of screenshots.

## 2. Create a room and two IFs

In A, create **E2E — your name** and share its URL with B. Use these exact resource names:

| Person | Gives up to | Needs at least |
| --- | --- | --- |
| A | 2 `E2E notebook` | 1 `E2E pen` |
| B | 1 `E2E pen` | 3 `E2E notebook` |

- [ ] In A’s **Write an IF**, use **Describe your IF → Draft with AI**. Check/edit its output to match the table, then review and publish. AI must not publish automatically.
- [ ] Publish B’s IF manually. Refresh: both persist, posting is free, and the combination is **one notebook short**.
- [ ] Start a spare draft, leave and return. Its text should remain in the same browser/account. Discard it afterward.

## 3. Negotiate and approve

- [ ] In A, connect both IFs and **Share Opening**. Try **Find a way · AI** and inspect its evidence or explanation. It must not change offers automatically.
- [ ] In B, open that link and counteroffer on A’s IF: increase A’s give limit to **3 notebooks**, keeping its need at **1 pen**. In A, review and accept.
- [ ] Review the Fit in both profiles: **3 notebooks go to B; 1 pen goes to A**. Approve in A, then B. One approval must not finalize it.
- [ ] Refresh and open **Your exchange → Agreements**. Both should see the saved agreement, with no CKB fee for barter. Agreement is separate from physical handover.

## 4. Currencies and Fiber receipts

- [ ] In A, open **Currencies → Provider IFs → Your provider IF**. Publish an E2E provider with two accepted currencies, two output capacities and a 1% fee. These are declared capacities, not deposits.
- [ ] In B, find it, review a small quote’s sources/fees/net/expiry, then reserve and cancel **before Fit approval**. Capacity should return without a charge. Expired quotes need refreshing; fees above 5% must be rejected.
- [ ] In B, inspect **Wallets → Network readiness** and the existing payment agreements. The native receipt example is **1,210 CKB gross − 10 fee = 1,200 net**. The currency example has separate cWBTC/CKB receipts. Refresh; do not resend.

Use the saved receipts for this test and leave the old local Fiber nodes stopped. Test cWBTC has no monetary value. USDT/USDC price support does not mean verified settlement. Stop at review for new currency Fits; payments are separate, not atomic.

## 5. Sign in with a wallet and test recovery

- [ ] **First time with this wallet.** From your active account, choose **Account access → Link a signing wallet**. Pick **JoyID** in A or **UTXO Global** in B on CKB testnet. Check the address and balance. Choose **Sign to link this wallet** and approve the account message. A transfer request here would be an issue. If the wallet already shows **Linked**, continue to the next check. Try cancelling a prompt once and retrying. Mark an unavailable wallet as blocked.
- [ ] **Return with the same wallet.** In a fresh browser profile, open **Account access → Sign in with linked wallet**, pick the same wallet, then choose **Sign in with this wallet**. After signing the message, check that your original IFs and agreements appear. The separate **Wallets → Connect CKB wallet** control lets you inspect an address and balance. Use the Account access buttons for sign-in.
- [ ] **Test the backup on your phone.** If A has no saved recovery key, generate one on A's account, save it privately and choose **Activate saved key**. On your phone, use **Return to your account** with that key. Published records should return. Drafts stay on the device where you wrote them.

## 6. Quick phone/design pass

Visit the landing, room, Fit, account and currency screens. No need to redo the exchange.

- [ ] Readable type, consistent spacing/alignment, no clipping or page-wide sideways scrolling; the board’s horizontal scroll works.
- [ ] Clear unfrosted checkboxes, thin single focus borders, usable search and tap targets.
- [ ] Desktop Tab/Enter/Escape and reduced-motion mode work. Note confusing or visually weak areas too.

## Report each issue like this

```text
Screen/link + device/browser:
Steps:
Expected:
What happened:
Impact: blocked / inconvenient / visual polish
Screenshot/clip (hide credentials):
```

Send one combined list. After fixes, recheck affected steps rather than repeating everything. The separate 20-second demo-video opening is planned; it is not the app’s opening animation.
