# Fiber Product Hackathon compliance

**Submit all four answers on [CKBoost](https://ckboost.netlify.app/campaign/0x279c0e333974713deec12ddb210bb787ae07ae54b884cbc141d26fe9f03ca450) by Friday, 18 December 2026 at 23:59 UTC.** That is Saturday, 19 December at 00:59 in Lagos. Aim for Friday evening in Lagos. Use external links for media. Keep invitation codes, private keys and credentials out of submissions and recordings.

[Four draft answers](QUEST_3.md) · [Judge walkthrough](REVIEW_GUIDE.md) · [Recording plan](DEMO_RUNBOOK.md) · [Official rules and criteria](https://talk.nervos.org/t/show-me-the-use-case-fiber-network-product-hackathon-announcement/11371)

## Position on December 16

Checked the announcement, the December 5 registration email, the December 11 final-week update and the published Quest 3 prompts. The organizer accepts a public interface with a video that fully explains and demonstrates the Fiber functionality.

| Requirement | Evidence and remaining work |
| --- | --- |
| Eligibility and team | The organizer confirmed registration on December 5. A solo entry is eligible. The entrant confirmed original work begun for this event on or after December 4. The submission identifies the sole builder. Credit sources and keep the project focused on the product. |
| Earlier quest | The entrant reports submitting Quest 2. Its answers were unavailable for comparison. Check the final claims against them. |
| 1 · Pitch | Three sentences describe the customer, the failed trade and what becomes possible. |
| 2 · Video | [Revised demo](https://im-in-if-8lka.onrender.com/demo/) · about 6:04. [Payment proofs](https://im-in-if-8lka.onrender.com/demo/#payments) covers the ticket payouts and fee, the confirmed wallet deposit and a separate escrow order. |
| 3 · Interface and instructions | [Laptop exchange](https://im-in-if-8lka.onrender.com/#rooms/exchange) worked without credentials at phone and desktop widths. The five sample offers can be matched and reviewed. Real participants use separate invitations. |
| 4 · Working product and next steps | The draft covers implementation, testnet limits, founder testing, distribution, revenue and the next pilot. No external feedback was reported. Only add findings that actually occurred. |
| Private source review | **Pending.** Only the owner had repository access at review. Ask Lotus for verified judge accounts or the approved private delivery method. Confirm a judge can open the source and guide. A private link alone grants no access. App invitations and source permissions are separate. |
| AI review | The entrant must personally review the code, README, recording and answers and be able to explain them. Keep any eligible AI tooling claim separate, with expense evidence. The optional allowance is up to US$20. No claim is assumed. |

## Documentation evidence gate

The [review guide](REVIEW_GUIDE.md) maps the nine judging criteria to evidence. [Status](STATUS.md) records the fresh-install rehearsal, browser checks and known limitations. Follow the [documentation workflow](DOCUMENTATION.md) and [evidence review instructions](../.agents/skills/evidence-docs/SKILL.md) for changes.

### Customer and business assumptions

- [IVOLTE](https://www.ivolte.com/swap) describes WhatsApp trade-in valuations for laptops and other devices. [iSwap](https://iswap.ng/) offers phone swaps and repair services. These establish familiar alternatives. They do not tell us how many trades fail, what those failures cost or whether people will adopt I’m In If.
- Start with three repair shops in Lagos. Ask each to describe the last trade-in it turned down, how often that happens and what it tried instead. With permission, have them invite the missing participant into one real negotiation. Measure invitations, first offers, approvals, completions, support time and repeat trades without incentives. Record failures too.
- Estimate the opportunity from observed shops × stalled trades per month × the fraction a third offer can rescue. For illustration only, three shops × five stalled trades × 20% would be three saved trades per month. The shop count is a proposed pilot size. The other numbers are assumptions. A broader market estimate needs measured inputs.
- Track the 1 CKB success fee separately from the currency provider’s fee, which the provider sets up to 5%. Testnet activity earns no real revenue. Compare potential revenue per completed trade with hosting, support, liquidity, routing and AI costs. Measure acquisition spend per repeat shop. Evaluate [premium receiving](../PRODUCT.md#proposed-premium-service-for-merchants) and [translation](../PRODUCT.md#premium-ai-translation) only after testing demand. Neither subscription has paying-customer evidence.

## Fiber evidence gate

Use the project’s own nodes. The organizers supply no shared LSP. The announced rc2 release, hosted LSP tools and SUSD faucet are options. The [recorded tests](STATUS.md) use the tested configuration, including Fiber v0.11.0-rc1 and official test cWBTC. Do not claim an upgrade or stablecoin payment without evidence.

| Evidence | What it supports |
| --- | --- |
| [Native testnet receipts](evidence/FIBER_REHEARSAL.md) and [cWBTC receipts](evidence/CWBTC_REHEARSAL.md) | Earlier operator-funded rehearsals. Their historical 10 CKB fee and wallet arrangement differ from today’s checkout. |
| [Kora ticket Fit](evidence/ticket-fit-testnet-20261218.json) | The 18 December recording shows two independent testnet payouts and collection of the 1 CKB fee after all three participants confirmed. The handover was staged. |
| [Funded order](evidence/held-currency-order-testnet-20261216.json) | A fixed-price currency order with four payment hashes. The escrow service earned 1 CKB after both payouts. This proves that order only. |
| [Room checkout](../src/payments/personal.ts) and [failure tests](../tests/personal-checkout.test.ts) | Check the original invoice and attempt before retrying. Distinguish reserved, paid, canceled and expired states. A payment receipt cannot establish physical delivery. |

For the recorded journey retain the network, approved amounts and assets, agreement identifier and matching receipt hashes. Verify each leg independently. Do not expose preimages, session details or RPC secrets. Mark every simulated step. A standalone exchange receipt cannot prove a three-person Fit.

## Final review

- [ ] Confirm the organizer’s private review method and successful source access.
- [ ] Watch the full recording. Verify the same trade from initial need to completion, label simulations and compare its receipts with the original payment records.
- [ ] Open the hosted interface and final video signed out. Submit the two public links on CKBoost.
- [ ] Review the AI-assisted material personally. Check the README, Quest 2, pitch, limitations and roadmap for consistency.
- [ ] Submit the four fields through CKBoost. Check the submission status and save the confirmation privately.
