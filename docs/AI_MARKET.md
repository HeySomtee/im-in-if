# AI assistance and reference prices

Use [the README walkthrough](../README.md#ask-the-assistant-review-the-result) to try the app. This document explains what can be trusted, what leaves the app, and what happens when providers fail. [STATUS](STATUS.md) owns executed evidence.

## AI works through the exchange engine

`/#rooms/:id/new-if` offers optional natural-language drafting. Explicit quantities and units become editable give caps, need minimums and availability. Ambiguity produces questions. The user chooses whether to replace the form, then reviews and publishes normally. Extraction is probabilistic: every field remains subject to human review.

`/#openings/:id/assistant` runs a controlled pipeline:

1. Read the current Opening and its unmet resources.
2. Ask a model for up to three resource queries, then execute those queries against real active IFs in SQLite.
3. Check up to 120 distinct candidate offers with a 4,000-state search budget, retaining up to three Fits that include every existing Opening member.
4. Ask for up to three alternative give caps on existing IFs. Reject changed minimums, availability, resource identities, invalid amounts and alternatives that do not form a Fit or improve a gap without worsening another.
5. Present the verifier's result summary, candidate Fit review links and editable counteroffers. Increased capacity is proposed, never proven stock. Only the IF owner accepts a counteroffer; approval and payment remain separate.

The server, not model prose, supplies result counts and verification claims. The activity list contains executed tool events and outcomes, not private model reasoning. Search is bounded and can miss solutions. The saved result is revalidated when read; withdrawal or expiry of a discovered member and changed Opening revisions disable previous result actions. Normal Fit review checks current state again.

## Viewer translations

In a room, select a published offer and choose **Translate offer** in its inspector. On a shared Fit, choose **Translate offer**, then the offer to read. Select **Read in** and choose **Translate**. **Show original offer** reopens the source wording. Quantities, dates, payment assets and approvals come from the saved terms.

The model receives the title, non-currency item labels and target language. The server checks the slot count and order, currency symbols, numbers and text before caching. Every request checks the current viewer’s access. The key identifies the offer version and language. An identical cached result uses no model call.

| Server setting | Behavior |
| --- | --- |
| `IF_TRANSLATION_MODE=pilot` or empty | Admitted testnet participants can translate at no charge. |
| `IF_TRANSLATION_MODE=premium` | Only application accounts listed in `IF_TRANSLATION_PREMIUM_ACCOUNTS` can translate. Enter the operator-granted IDs separated by commas. A grant does not charge a card or wallet. |
| `IF_TRANSLATION_MODE=off` | Everyone can read original offers. Translation is unavailable. |

A new translation can use the configured OpenAI or Anthropic adapter. The pilot allows ten uncached attempts per account and one hundred across the app per UTC day. Retries after a rejected model response can use another attempt. Concurrent requests for the same version and language share one result. [Premium revenue hypothesis](../PRODUCT.md#premium-ai-translation)

For each accepted model response, the server records the provider, model, reported input/output tokens and whether fallback was used. Operators can use those counts and their provider bills to evaluate the cost of the pilot. A cache hit adds no new model-usage row.

### Room spelling in drafts

An AI draft retains the original item spelling. If exactly one known item in its room differs by one letter, the draft shows the room term and **Use “…” instead**. The manual picker fills its field when you select a suggestion. **Undo** restores the text you typed. Identifiers containing model numbers require an exact match. Custom names join the room catalogue when the offer is published. Other rooms cannot suggest them.

## Providers, privacy and recovery

Server-only `OPENAI_API_KEY` selects `gpt-6.2-sol` through Responses structured output. `ANTHROPIC_API_KEY` enables `claude-haiku-5-5` through Messages structured output. HTTP, timeout, incomplete or malformed JSON failures can fall back to the second configured provider. A refusal does not trigger a bypass attempt. Business validation runs after the response and can reject it. Two valid credentials are helpful but not required for manual flows.

Starting AI explicitly sends the user's request and relevant offer terms to the configured model provider. Browser cookies, credentials, wallet proofs and raw actor IDs are not part of the model context. OpenAI requests set `store:false`; this is not a promise of zero provider retention. The app stores actor-scoped results, request fingerprints, executed steps and token-count/model provenance in its local database. It does not log keys or provider response bodies. Do not include private details in requests.

A saved run survives page reload. The same request ID and payload returns the existing run; changing the payload with that ID is rejected. The client retains the pending request ID after a lost reply. Interrupted server runs become explicit errors on restart; start a new run to continue. Limits are 20 requests per browser identity per hour, 100 total per UTC day and three concurrent runs. The global limit protects the local demo budget; cookie identities are not production abuse prevention. Each provider call has a 25-second timeout and 3,000 output-token cap.

## Prices and fee arithmetic

`MARKET_DATA_PRIMARY_API_KEY` is a CoinGecko **Demo** key. CoinPaprika's public ticker endpoint is the second source and needs no key. `MARKET_DATA_SECONDARY_API_KEY` stays blank/reserved. Exact market IDs are fixed in [prices.ts](../src/market/prices.ts); these IDs do not establish a CKB asset's issuer or type script.

The service fetches CKB, USDT, USDC and BTC USD prices in parallel, validates source identity and timestamps, coalesces concurrent reads, and caches for at most 60 seconds without extending any source's ten-minute freshness horizon. A surviving source can be displayed after the other fails; estimates require both assets to have two fresh sources agreeing within 2% of CoinGecko's value. Expired page checks are marked for refresh. No timer calls a paid model or silently creates a quote.

Reference conversions use integer base units and USD prices scaled to 10¹². Stablecoins use actual observed prices, not an assumed dollar peg. Output is rounded down. Provider fee = floor(gross output × fee basis points / 10,000); net = gross − fee. Rounding therefore cannot exceed the declared rate, including tiny amounts. Rates from 0 to 500 basis points are accepted; 501 is rejected. The app supports up to 10¹² base units per estimate, eight decimals for CKB/test cWBTC and six display/estimate decimals for the two reference stablecoins. These reference decimals do not verify a particular on-chain issuance.

Changing an input hides the old estimate. Expiry blocks reuse; refresh obtains a current reference. No estimate is a liquidity reservation, deposit, executable exchange or guaranteed payout. The independent **10 CKB Fit success fee** is disclosed and applied by the real matcher when an actual Fit has a CKB payout; it is excluded from this reference calculator. See [asset support](ASSET_SUPPORT.md) before enabling token payments.

## Review and sources

Deterministic checks: [AI tests](../tests/assistance.test.ts), [price/rounding tests](../tests/market.test.ts). UI contract and rendered evidence: [design study](design/studies/ai-market-assistance.md). Provider assumptions were checked against official documentation on December 10, 2026:

- [OpenAI structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs) and [gpt-6.2-sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol).
- [Anthropic structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) and [Haiku 5.5 migration](https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide).
- [CoinGecko Demo simple price](https://docs.coingecko.com/demo/reference/simple-price) and [CoinPaprika exact-coin ticker](https://docs.coinpaprika.com/api-reference/tickers/get-ticker-for-a-specific-coin).

These integrations do not prove production capacity, asset liquidity, customer demand or an application Fiber payment.

The separate [provider workflow](PROVIDER_IFS.md) adds persisted multi-branch terms and logical reservations against declared capacity. The plain currency calculator remains reference-only and reserves nothing. The calculator and reservation alone do not verify funds or execute a token payment. The separate exact-asset approval and authorization path now has [real testnet cWBTC evidence](evidence/CWBTC_REHEARSAL.md). Test cWBTC uses BTC as a labeled demonstration reference; the test token has no monetary value or redemption promise.
