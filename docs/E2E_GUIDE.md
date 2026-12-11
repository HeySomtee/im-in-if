# I’m In If — simple E2E guide

[Open the app](https://im-in-if-8lka.onrender.com). Do the main journey once on desktop, then the short phone check. Mark each section **Pass / Issue / Blocked**. Collect corrections in one list; continue past blocked steps where possible.

## Set up two people

Use two separate browser profiles or browsers, **A** and **B**. Ordinary tabs share an account.

Open your private local `scratch/render-access/owner-access.txt`:

- **A:** use your joined account, or join through **Account access** with your unused invitation. Save and activate a recovery key. If already joined elsewhere, recover that account instead of reusing the invitation.
- **B:** use **Return to your account** with the **Payer / requester** recovery key. Both should show participant access active.

Keep those credentials out of screenshots. This pass needs **no new token transfers**; use saved receipts. Leave the old local Fiber nodes stopped.

## 1. Opening and browsing

- [ ] Try the opening, Replay, Skip and Escape. Check the logo settles into the header.
- [ ] Search Rooms, clear it, open a result and use Back. Typing and focus should stay stable.
- [ ] In **Laptop exchange** and **Saturday at the hall**, connect the final example contribution. Partial connections show a gap; a valid Fit gets the short flare. Examples cannot approve or pay.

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

Test cWBTC has no monetary value. USDT/USDC price support does not mean verified settlement. Stop at review for new currency Fits; payments are separate, not atomic.

## 5. Wallets and recovery

- [ ] Connect **JoyID in A** and **UTXO Global in B**, using testnet. Cancel once, then retry; confirm the expected address/balance. Note unavailable wallets as blocked.
- [ ] Save recovery access first, then **Link a signing wallet** in Account access. Try **Sign in with linked wallet** in another browser session: the same IFs/agreements should return. Connecting alone is not linking.
- [ ] Recover A on your phone using its saved key. Published records return; drafts stay on their original device. Account signatures must not request transfers; connecting does not fund Fiber nodes.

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
