# Fit review, payment details and wallet receipts

A trader reviewing a Fit needs to see who gives what, what the recipient keeps and which action commits them. A returning wallet user needs to recognize the last confirmed payment and reopen its agreement.

## What changed

- **Before approval.** The original desktop Fit put exact transfers, the fee and participant decisions in one long sidebar. The transfer list now sits under the board. Total funded, success fee and recipient net sit together above the approval button. New CKB offers explain the current success fee during entry. Signed agreements display their stored amounts. The screenshots use a saved 11 CKB agreement with a 10 CKB fee and a 1 CKB payout. [Original review](trade-wallet-evidence/fit-approval-before-20261215-211157-9caa27.png) · [Revised review](trade-wallet-evidence/fit-approval-desktop-20261215-211659-4e0948.png)
- **During settlement.** An approved barter has one handover action. A payment agreement offers **Review payments**. It opens a right-hand sheet on desktop and a bottom sheet on phones. Each leg shows its direction, exact quantity, status and available actions together. Long test-token descriptions move below the rows. The close button stays in a fixed header while the content scrolls. [Phone payment details](trade-wallet-evidence/cross-currency-payment-phone-20261215-211157-da6742.png)
- **After payment.** The in-app wallet shows sent and received amounts, collected Fit fees, and captured currency-order deposits, payouts or refunds. Each receipt identifies the counterparty and local verification time and links to the agreement or order. A separate link opens the address on the CKB testnet explorer for on-chain deposits and withdrawals. The signed quantities and dated rows draw on Neuron’s transaction history. [Phone receipts](trade-wallet-evidence/verified-wallet-receipts-phone-20261215-211659-0cf9d2.png) · [Nervos Foundation report, p. 27](https://www.nervos.org/assets/pdfs/Nervos_Foundation_Annual_Report_2023.pdf#page=27) · [CKB network explorers](https://docs.nervos.org/docs/getting-started/ckb-networks)

## Verification

- Captured the review, handover, wallet, mixed-asset checkout and offer list at 1366, 390 and 320 pixels. All 15 views fit the viewport. The local payment fixture used synthetic amounts and receipts with original UI components.
- Tabbing from the page reaches **Review payments**. Enter opens the sheet. Tab reaches its close button, Escape returns focus to the opener, and touch opens and dismisses the sheet. Phone action targets measure at least 44 pixels in the payment controls.
- Ran the barter journey against a fresh local database. Two independent participants posted offers, approved their Fit and confirmed handover. Refresh preserved the agreement and a third participant could not see private history.
- Receipt tests cover held versus collected fees, the saved fee split, unrelated transfers within one Fit, retained token amounts, pagination and the separate customer and provider roles on currency orders.
- An independent desktop and phone review found the desktop approval jump duplicated the visible decision. It is now offered on narrow layouts where the decision is below the board.
