# App spacing revision

December 11, 2026. Local engineering verification; the current delivery status is recorded in STATUS.

## Brief and spatial thesis

People reading a result, reviewing a proposal or choosing the next action need a clear heading, closely related explanation and separated action. Preserve the approved compact charcoal/glass world, operational font sizes, phone touch targets and cinematic identity. The memorable element remains the Fits pad; empty states should quietly make the next step obvious.

Treat heading and copy as one group (8px); leave 16px before its action. Keep generous separation between task groups without widening every form or padding every data row. Reuse the existing app-empty, directory, inspector and form roles. Preserve DOM/focus order; allow long copy to wrap, and reflow four currency choices into two columns on the narrowest phones. Scope includes empty/search/error states, populated lists, provider forms, opening/counteroffer review, network guidance, account and wallet surfaces.

## Baseline

Desktop 1366px and phone 390px renders reproduced zero heading-to-copy and copy-to-action gaps in the reported currency request state and other app-empty consumers. The shared compact-preview reset had equal specificity to component margin/font declarations and could win by import order. Room descriptions and offer inspector metadata were also affected. The layout detector returned no findings; computed browser values and actual renders established the defect.

Independent layout review confirmed the existing composition works in account, IF composer, provider form and landing. Preserve those rather than applying blanket whitespace. A further 320/768px pass found the provider currency-choice row overflowed at 320px.

## Implementation

The shared margin/type baselines use :where for element names so component roles reliably win. Empty states use explicit grid rhythm with shared copy/action tokens. Network channel guidance gets its missing heading gap. Narrow provider choice groups become two columns without changing checkbox material or reducing hit areas. A second visual pass found touching wallet actions and a provider review name against its terms divider. The wallet uses a spaced vertical stack with a separate node section; the review terms have an explicit component-scoped margin. No payment, matching, identity or server behavior changes.

## Verification

The [sanitized verification record](spacing-evidence/verification.json) records 92 post-fix route/viewport captures across 1366, 768, 390 and 320 CSS pixels, with no document overflow. A separate 19-view interaction/accessibility pass has zero automated WCAG A/AA findings or page errors. It covers search clear/focus and failure/retry, clear checkbox keyboard activation, long provider names, unbroken empty-state copy, wallet chooser/popover and real local quote review from current public market feeds. No reservation or payment was sent. The 683px reflow stress case approximates 200% desktop zoom; it is not a native browser-zoom check.

Measured gaps in the reported empty state changed from 0/0px to 8px heading-to-copy and 16px copy-to-action. Room descriptions regained 5px, inspector metadata 10px. Empty-state h2 regained its intended 18px. Existing provider forms, account, landing, ledger and counteroffer structures retain compact scale. Independent review inspected rendered comparisons and the CSS diff; its two follow-up defects were corrected and rechecked. Both layout scans returned no findings; this did not replace visual review.

The hosted existing CKB receipt was inspected read-only at desktop/390/320 as a baseline: both paid legs remain present and no payment request was made. This is not evidence of a new transfer. Installed-wallet signing and owner acceptance remain separate gates.

## Representative evidence

| State | Before | After |
| --- | --- | --- |
| Currency requests, desktop | [Before](spacing-evidence/requests-before-desktop-20261211-141550-28767b.png) | [After](spacing-evidence/requests-after-desktop-20261211-141550-314ce4.png) |
| Currency requests, phone | [Before](spacing-evidence/requests-before-phone-20261211-141550-5b5ce0.png) | [After](spacing-evidence/requests-after-phone-20261211-141550-a3d305.png) |

[Narrow currency choices](spacing-evidence/provider-choices-narrow-20261211-141550-7a5861.png) and [wallet menu](spacing-evidence/wallet-menu-spacing-20261211-141550-4c3d56.png).

## Room discovery and the first offer

December 15, 2026. The review covered the landing page, navigation, account settings, room discovery, room creation and offer composer at 1366, 390 and 320 pixels.

In an empty room, **Make the first offer** and **Copy room link** now fit on the first phone screen. **How a room works** opens with Enter or a tap. Search and **My IFs** appear when the room has offers. [Before on a phone](spacing-evidence/empty-room-before-phone-20261215-230414-5d5283.png) · [After on a phone](spacing-evidence/empty-room-after-phone-20261215-230414-edb08f.png)

Discovery searches room names and descriptions. An empty search offers **Clear search** and returns keyboard focus to the field. Inside a populated room, offer search keeps focus as results update. The local browser walkthrough checked typing across updates, filtering, clearing and returning from an out-of-range page. An independent reviewer inspected the phone actions and the desktop search recovery. [Desktop search](spacing-evidence/empty-room-search-desktop-20261215-230414-0a54c0.png)

