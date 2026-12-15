# Reading and writing offers across languages

A buyer reading someone else’s IF needs the meaning of the trade before approving it. An author needs to recognize the room’s item and keep their own spelling when the suggested match is wrong.

## Decisions

- The owner’s Spanish offer showed five books for fifty pens. The source offered little help to an English-speaking viewer. **Translate offer** now sits beside the actual terms in the room and in shared Fit review. The reader chooses a language. The app preserves the signed quantities and currency identities and keeps the original wording available. [Desktop offer](offer-language-evidence/published-offer-translation-desktop-20261215-213718-f67e25.png)
- A room with a published **kora ticket** can suggest that item for **koran ticket**. The AI preview identifies the room spelling and offers the alternate wording in place. Choosing the original also restores it in the generated title when the spelling supplied that title. [Phone spelling correction](offer-language-evidence/draft-room-spelling-phone-20261215-213718-9b4b95.png)
- Selecting the full Lenovo item fills the editable field. The compact confirmation and **Undo** stay beside it. Arrow Down highlights a suggestion and Enter accepts it, matching the editable list pattern. [Phone item field](offer-language-evidence/room-item-completion-phone-20261215-213718-33100f.png) · [W3C combobox guidance](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/)

## Rehearsal

- Used a disposable local store, two independent accounts, the built frontend, the real offer API and deterministic English and Arabic model responses. A viewer read and compared the original Spanish offer in a room and chose it separately in Fit review. The result received keyboard focus. The browser derived right-to-left direction for Arabic. [W3C direction guidance](https://www.w3.org/International/questions/qa-html-dir)
- Exercised the picker, draft correction, reversal in the preview and reversal after copying to the form. The final offer review restored the original title, item name and quantity. Repeated at 1366, 390 and 320 pixels with no horizontal page overflow or browser errors.
- Server tests cover cache access after withdrawal, membership in archived agreements, Premium grants, duplicate requests, daily allowances, altered currencies and numerals, invalid output and room isolation. The paid-model response quality for each language remains a separate live evaluation. [Model and access contract](../../AI_MARKET.md#viewer-translations)
- An independent desktop and phone review found the amounts and spelling controls legible and picked up a redundant disabled button after translation. The result now receives focus directly. The original disclosure lets a phone reader compare the source in place.
