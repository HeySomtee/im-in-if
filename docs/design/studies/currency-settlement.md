# Exact currency Fits and verifiable completion

December 10, 2026. Mode: **Operate**. Audience: a requester, recipient or liquidity provider reviewing an exchange. Task: understand exact obligations, approve independently, authorize each payment, then inspect receipts. Memorable event: a verified receipt appears for its bound leg; no matching flare is reused as payment confirmation.

## Direction and baseline

Preserve the approved charcoal/sand/glacier system, small typography, 52px header, shared glass and clear-glass checkboxes. The previous payment screen only labeled native CKB and gave no completion path for barter. The existing provider pages stopped at planning reservations. Reuse their rows and decision panel rather than introduce a second visual system.

The first rendered pass used the shared GlassPanel but doubled its inner inset, buried the phone decision and failed with an 80-character unbroken participant name. Independent review required focused first-viewport decision/payment jumps, one inset, long-name wrapping, explicit selected-Opening context, complete fee totals before actions, persistent action errors and stored exact-asset display. The final pass applies those corrections without moving or hiding the transfer terms.

## Changed journey

- **Prepare:** a held quote shows provider, gross input, final recipient net and fee context; search/pagination chooses an Opening without a long dropdown. The chosen destination remains explicit when search results change. Missing configured assets are actionable blockers.
- **Review:** exact transfers precede participant minimums. The separate fee, all-asset readiness and each approval remain explicit. A top-level action scrolls and focuses the decision or payment region on phones.
- **Payment:** each recipient prepares its own bound invoice and each payer authorizes separately. Token script identities are available in authorization and receipt details. Polling cannot erase a failed action. A safely renewable invoice keeps its old reference in history.
- **Completion:** actual Fiber completion state updates the heading and receipts action. Participant obligations and the separately authorized fee remain distinct. Barter completes without a fabricated monetary receipt.
- **Network:** private paired-channel state and configured identities are inspectable; balance/readiness is not a guarantee of payment.

## Evidence boundaries

The browser currency journey uses isolated accounts, a synthetic UDT type script and mock loopback Fiber RPC. It exercises the real HTTP/app/database path but moves no real tokens. Its quote window is extended only inside the ignored audit fixture to allow repeated visual inspection; production quotes keep their source expiry. Real native CKB evidence is separate: [authorized payout and fee](../../evidence/FIBER_REHEARSAL.md), restored read-only after restart.

The final 22 responsive views at 1366/390/320 pass axe WCAG 2A/AA/2.1A/AA with no page errors or document overflow. They include keyboard approval, three-person approval, both synthetic asset payments, separate protocol fee, inventory reconciliation and a lost approval reply. The correction run also checks retained destination across an empty search, first-viewport keyboard jumps, route failures surviving a later successful poll, explicit Retry, 80-character names at 320/390 and archived terms after current token configuration disappears.

Impeccable context loading was unavailable earlier in the session; no detector run is claimed. Existing project/Thinh guidance and isolated headless Edge/Playwright supplied rendered evidence. Shared screenshot originals are retained; named copies use Lagos timestamps and fresh suffixes.

## Sources and contracts

[Approved design](../../../DESIGN.md), [UI workflow](../UI_WORKFLOW.md), [provider contract](../../PROVIDER_IFS.md), [payment contract](../../FIBER_PRODUCT_CONTRACT.md), [exact-asset checks](../../../tests/asset-settlement.test.ts), [pinned Fiber RPC](https://github.com/nervosnetwork/fiber/blob/v0.11.0-rc1/crates/fiber-lib/src/rpc/README.md). No external art or dependency stack was added.

## Named evidence

- [currency-fit-review-desktop-20261210-133144-f6636f.png](settlement-evidence/currency-fit-review-desktop-20261210-133144-f6636f.png)
- [currency-fit-review-phone-20261210-133144-3ad7a9.png](settlement-evidence/currency-fit-review-phone-20261210-133144-3ad7a9.png)
- [currency-fit-synthetic-complete-phone-20261210-133144-6ecdf1.png](settlement-evidence/currency-fit-synthetic-complete-phone-20261210-133144-6ecdf1.png)
- [verified-fiber-receipts-desktop-20261210-133144-1cb1c9.png](settlement-evidence/verified-fiber-receipts-desktop-20261210-133144-1cb1c9.png)
- [fiber-network-readiness-phone-20261210-133144-58871e.png](settlement-evidence/fiber-network-readiness-phone-20261210-133144-58871e.png)

All 90 repository tests, typecheck, production build, 45-page documentation check and isolated documentation startup pass. The backend reviewer independently passed 25 focused payment/asset cases and returned Ship for the local backend scope. UI review verdict and fresh-checkout revision are recorded in STATUS after their final checks.

The first review captures remain intact for comparison: [initial desktop decision](settlement-evidence/currency-fit-review-desktop-20261210-132121-9e7b0f.png) and [initial completed phone](settlement-evidence/currency-fit-synthetic-complete-phone-20261210-132121-1b8dd7.png). The 13:31 packet above supersedes them.

## Independent final review

The UI reviewer returned **Ship for the reviewed currency-settlement UI scope**. Independent headless Edge checks covered 320/390/1366 layouts, 44px phone actions, 16px decision headings and focused keyboard jumps. GET-only response overrides verified that an already-paid hash closes authorization, a changed hash requires fresh review, and expiry disables Pay. Those checks sent **zero payment requests**. No material UI findings remained; physical-device and installed-wallet verification are still outside that evidence.
