# Fiber Product Hackathon compliance

Nervos Community Catalyst organizes the event. The December 16 review confirmed the deadline, required hosted interface, demo video and private judge access in the [official announcement](https://talk.nervos.org/t/show-me-the-use-case-fiber-network-product-hackathon-announcement/11371). Registration and final submission are through the [CKBoost campaign](https://ckboost.netlify.app/campaign/0x279c0e333974713deec12ddb210bb787ae07ae54b884cbc141d26fe9f03ca450).

**Official close: Dec 18, 2026 23:59 UTC / Dec 19 00:59 Lagos.** Internal freeze: Dec 11; see SPRINT.md.

| Requirement | Evidence needed | Status |
| --- | --- | --- |
| New user-facing product, no repurposed project | Truthful provenance | Owner confirmed kit started for event on/after Dec 4; references supply patterns only |
| Individual/team CKBoost registration and submission | Registration and final quest | Not yet verified |
| Functional demo and hosted UI | Reachable interface, reproducible run | The [public app](https://im-in-if-8lka.onrender.com) passed guest checks and two invited accounts exercised the order flow on December 16. Judges need individual invitations for participant actions. [Test record](STATUS.md) |
| Fiber relevance and video demonstrating functionality | Approved real testnet leg and verifiable persisted receipt | [Native payout](evidence/FIBER_REHEARSAL.md), [provider cWBTC payout](evidence/CWBTC_REHEARSAL.md) and [two-approval escrow exchange](evidence/held-currency-order-testnet-20261216.json) verified. Final recording pending. |
| Source access | Public code OR private access for judges | Private repo created; judge access pending organizer identities |
| Summary, team, technical explanation | Truthful submission answers | Prepare against actual implementation |
| Audience, research, validation, acquisition, viability | Real observations with hypotheses identified | Repair-shop pilot proposed/unvalidated |
| Roadmap/go-to-market | Focused next steps/adoption | Include the [Premium after-hours receiving pilot](../PRODUCT.md#proposed-premium-service-for-merchants) for repair shops and currency providers in the final quest. Label the subscription as proposed and the 1 CKB Fit fee as the existing model. |
| Disclose mocks/incomplete work | Visible sample/testnet labels | Required in previews and payment states |
| AI assistance permitted; allowance up to $20 optional | Honest attribution/expense evidence if claimed | AI-assisted work reviewed/tested |

Judging includes completeness, UX, Fiber/CKB relevance, technical quality, usability, market viability, documentation, usefulness and future potential. No separate tracks or specified video duration found. The old brief’s 1m40s cut is editorial, not an organizer requirement.

Final deliverables quest opens in the last week. Campaign returned a loading shell during research: exact prompts, limits, upload formats and later changes remain unverified. Recheck before recording/submission and record changes here. Do not claim full compliance while gates remain open.

## Documentation evidence gate

Use [REVIEW_GUIDE.md](REVIEW_GUIDE.md) to map judging areas to inspectable evidence. [DOCUMENTATION.md](DOCUMENTATION.md) requires documentation alongside code, reproducible instructions, honest capability labels and a final fresh-checkout rehearsal. The author and reviewer prompts live in the project [skill](../.agents/skills/evidence-docs/SKILL.md). This is part of delivery, not a final-day writing task.

## Fiber evidence gate

Use local/team-hosted funded testnet nodes; no shared public LSP. Verify RPC against the version actually run. Local nodes run verified v0.11.0-rc1; that installation alone is not payment evidence. Capture sanitized version, network, amount, asset, recipient, approved Fit/leg, hash, sender Success and receiver Paid. Never publish keys, preimages, RPC secrets or authorization headers.

Persist invoice/attempt identity before sending; recover before retries. Prove duplicate, timeout, failure and restart behavior. One leg cannot prove all legs, atomic exchange, mainnet value or pickup. Explicitly label any story-dollar/test-CKB demonstration conversion.

## Final review

In the business-model answer, include [viewer translation](../PRODUCT.md#premium-ai-translation). The demo grants testnet access to read IFs in another language. Premium access can be restricted per account. Merchants paying for that access is the revenue hypothesis.

- Fresh checkout reproduces a user-created Fit and payment without fabricated evidence.
- Hosted UI and private source access tested with intended audience.
- Video shows actual Fiber functionality and labels local/testnet/sample/incomplete behavior.
- Research is sourced or marked hypothetical; no synthetic validation.
- Summary, team, README, architecture, roadmap and quest agree with shipped behavior.
