# Fiber review and CKB wallets

8 December 2026. Operate mode. The person has found compatible IFs and needs to understand the exact net benefit, approve immutable transfers, then authorize only their own payment. The focal point is gross / fee / net; the memorable state is a receipt proven by both Fiber endpoints, distinct from proposal approval.

## Composition and changes

Reuse WorkspaceShell, Action, glass, compact DM Sans, white/sand/glacier identity and existing cinematic/scroll behavior. The new fee quote sits before approval. Native CKB uses integer shannons and explicit CKB formatting; no USD conversion. The payment plan appears after unanimous agreement, with independent payouts, a locked fee and separate participant completion confirmations.

The final authorization names the destination IF, node key, payment hash, amount and zero routing allowance. Uncertain outcomes remain visible and cannot trigger a duplicate send. Existing receipts survive missing runtime configuration. Only actual sender Success plus recipient Paid may produce a receipt.

The Wallets popover has a lazy-loaded CCC chooser. Initial inspection exposed nine JoyID signer variants above UTXO Global; the final version shows one preferred entry per wallet, with native CKB favored and JoyID/UTXO first. Connection does not fund a channel or authorize payment. Account changes clear stale proofs and release pending controls. Escape dismisses the native popover.

## Evidence and verification

- Two independent local browser identities published a 1,210 CKB gross / 1,200 CKB net Fit, reviewed 10 CKB before approval and recorded the agreement. Its payout and fee remain unpaid. No real payment is represented by these screenshots.
- Desktop 1366px and phone 390px: zero axe A/AA violations in tested wallet/unpaid states, no horizontal document overflow or page errors. Native focus/keyboard and reduced-motion behavior preserved. A stale publication notice was removed on entering review to keep approval higher on phone.
- Simulated UTXO Global provider, real unfunded ephemeral CKB key: rejected signature, account change during deferred signing, no stale verification POST, server proof and disconnect revocation passed. This is adapter coverage, not a test of an installed wallet or JoyID passkey.
- 30 domain/service tests and production build pass. Independent read-only reviewer: Ship for code and dry UI. Real settlement awaits explicit user approval after automatic review blocked transfer execution.

Representative images are copied below. Originals and bulk test sessions remain in ignored scratch/.impeccable folders. The owner-approved prior baseline is [live workspace](live-workspace.md). Source workflow: [Thinh's guide](../references/Thinh_Dinh_Design_Field_Guide.md), [UI workflow](../UI_WORKFLOW.md), [component contracts](../agent-library/components.md).

- [fiber-fee-review-desktop](fiber-evidence/fiber-fee-review-desktop-20261208-123605-74c56a.png)
- [fiber-fee-review-phone](fiber-evidence/fiber-fee-review-phone-20261208-123605-be162e.png)
- [ckb-wallet-menu-phone](fiber-evidence/ckb-wallet-menu-phone-20261208-123605-2820d5.png)
- [fiber-unpaid-plan-desktop](fiber-evidence/fiber-unpaid-plan-desktop-20261208-123605-b96ad6.png)

Final native-keyboard check: Escape closes Wallets and restores summary focus. An explicitly synthetic invoice fixture exercised the final authorization dialog (destination IF/key/hash visible, zero axe violations at 390px, Escape dismisses); every payment request was blocked and none was attempted. The final fee-review approval button fits entirely within 1366x900 and 390x844 viewports.
