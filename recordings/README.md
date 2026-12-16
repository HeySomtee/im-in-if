# Demo recording direction

Start with the [22-second animated opening](opening/README.md), then cut to the live room board. Use the [walkthrough shot list](../docs/DEMO_RUNBOOK.md#app-walkthrough-after-the-opening) for the full edit.

The exported video must be **9:00 or less**. Aim for **7:40** and trim further wherever the same feature proof stays clear. Use the [runtime and coverage plan](../docs/DEMO_RUNBOOK.md#runtime-and-coverage) to check the cut.

## Show an Indonesian offer draft

Use a short AI drafting shot to demonstrate language input. Keep the on-screen label **AI-assisted drafting · Indonesian input · reviewed by the user**. The app navigation remains in English; do not call this a translated interface or claim that every language has been tested.

Start at **Make an offer → Draft with AI**. Enter this exact request:

> Saya menawarkan maksimal 12 cangkir keramik jika saya menerima setidaknya 2 jam penggunaan tungku. Tidak ada batasan waktu.

Meaning: “I offer up to 12 ceramic cups if I receive at least 2 hours of kiln use. There is no time restriction.” Select **Generate draft**, wait for the saved run, then frame the extracted conditions. The expected interpretation is a give cap of **12 cangkir keramik**, a need minimum of **2 jam penggunaan tungku**, and no start or expiry date. The model must not invent a price, payment asset, participant, location or timezone. If it asks a clarification, show and answer it instead of implying that a draft succeeded. Check the actual returned terms before continuing.

Select **Use these conditions** and show the editable form. Confirm both quantities and the resource names. A resource name must use the same vocabulary as the offers it will match; any wording change is a visible user review, not an automatic cross-language match. Stop before posting unless that separate action is part of the intended recorded trade. The draft never approves a Fit or authorizes a payment.

Narration: “I can describe an offer in Indonesian. The assistant turns it into editable conditions. I check the item names, the maximum I give and the minimum I need before posting.” Record the provider/model receipt and capture date in the take notes. Reopen the saved run for retakes to avoid another model request. Retain the actual input and output in the private recording evidence; never include API keys or account recovery material.

In a December 14 browser run, OpenAI gpt-6.2-sol returned **12 cangkir keramik** and **2 jam penggunaan tungku**. The tester selected **Use these conditions** and verified the two editable quantities. The offer stayed unpublished. Record the live result and its provenance when filming.

## Record the desktop buyer and phone seller

Use a desktop buyer with **UTXO Global**, a phone seller with **JoyID**, and a currency provider on a third participant account. Label each person at the cut. Follow the same agreement when the seller hands over the item and receives their preferred currency.

Fund the seller’s **JoyID Testnet** address before the take. On the actual phone, start the built-in screen recorder in portrait. Capture **Wallets → JoyID**, then **Wallets → In-app wallet → Add funds**. Select JoyID as **Funding wallet** and choose **Review transfer → Sign in my wallet**. Hold on the confirmed deposit or **View transaction**. If the passkey prompt is hidden by the recorder, cut from transfer review to the confirmed result. Transfer the original phone recording to the edit workstation.

Call this transfer a CKB testnet deposit. At **Open a payment channel**, explain how Fiber works with the peer to commit funds on CKB. Continue into the same paid Fit once all three participants have the necessary channel liquidity. Keep the currency exchange in portrait through its treasury receipt.

For the ticket payout, keep the phone’s in-app wallet in front until the receipt appears. Over the real transfer say, “The seller is receiving in their phone wallet, so they keep it open until the payment lands.” Show the provider’s verified token payment to the seller and the buyer’s separate CKB payment to the provider. Check each receipt against the same Fit. If using an earlier take, identify its agreement and amounts.

After the verified receipt, use the [closing line and roadmap card](../docs/DEMO_RUNBOOK.md#app-walkthrough-after-the-opening) for Premium merchant receiving. Keep the phone-wallet footage with the live payment and the proposed after-hours service on the end card.

## Name Fiber’s role as it appears

Add a one-line voiceover or caption when each Fiber feature appears. Label **Add funds** as a **CKB testnet deposit**. At channel opening, explain that Fiber negotiates with a peer and locks the funding on CKB. On the payment screens, say what Fiber does at that moment, such as checking a route, carrying an exact-asset payment, reserving the fee with a hold invoice, or checking the original payment hash. Introduce the currency quote as the app’s pricing step and name Fiber when the two payments travel. Use the [shot-by-shot narration](../docs/DEMO_RUNBOOK.md#app-walkthrough-after-the-opening).

## Film the currency exchange in portrait

Switch to the app’s **portrait phone view** on the first **Currencies** shot. Carry that framing through the provider quote, both parties’ terms, the payments and the treasury receipt. Cut back to the wider walkthrough after the fee receipt. The opening’s illustrated payment paths introduce the idea earlier in the film.

Capture the responsive app at **390 × 844 CSS pixels** or a comparable portrait phone size. For the 1920 × 1080 edit, center the upright capture on charcoal and preserve its aspect ratio. Start wide enough to see the phone layout. Cut closer for the amounts and receipt statuses. Keep the asset name beside its amount and place captions in the side space. Hold each readable state before scrolling or cutting.

## Which exchange to show

### Put the currency exchange inside the main Fit

The buyer wants a ticket and offers CKB. The seller offers that ticket and wants test cWBTC. Aim for **0.01 test cWBTC** only if all routes can support it. Otherwise substitute the verified amount throughout the take. Show their two offers together in a shared Opening. Now bring in a third person who wants CKB and can provide cWBTC. All three get what they asked for in one Fit.

1. From a member account in the ticket Opening, open the provider’s listing. Switch from **Exchange** to **Room Fit**. Choose **Fixed amount**, enter the agreed amounts and choose **Send fixed offer**. The third person opens **Requests → Incoming orders**, opens the request and chooses **Accept fixed offer**. Show the CKB gross, success fee and provider net. Label this as a fixed price.
2. Back in the requesting account, choose **Reserve for 30 minutes → Prepare a currency Fit**. Under **Or choose one of your Openings**, select the ticket proposal. Check that the destination names the ticket Opening before choosing **Prepare exact Fit**. The default **Direct currency exchange** leaves out the ticket. Check that one agreement includes all three people, the ticket, both currency payouts and the fee.
3. After channel setup and before paying, capture **Assets → cWBTC → Can send** on the provider and the seller. The provider needs at least **0.01 cWBTC** outgoing and the seller at least **0.01 cWBTC** incoming on a usable route. Arrange the CKB side for the agreed payout and fee. The smaller E2E channel allocation was **0.000001 cWBTC**.
4. In portrait, hold on **Payment proof verified** for the token leg. Return to the same two channel balances. Show the provider’s **Can send** decreasing and the seller’s increasing by the **actual receipt amount**. Label each wallet. The **On-chain** column under **Assets** shows deposits outside Fiber channels. Finish with the CKB payout, physical handover and treasury receipt for this agreement.

Voiceover over the payment: “The buyer paid in CKB. The seller handed over the ticket and received cWBTC. The provider made both preferences fit. You can see the tokens arrive in the seller’s Fiber channel.”

**0.01 cWBTC is the filming target.** Use the receipts and amounts from the actual take. If capacity is smaller, use the original verified amount and punch in on the changing digits. Keep the 15 December two-person exchange or the older archive under its own caption if shown as supporting evidence. The three-person take needs its own verified receipts before the edit can call it complete.

Show the fee displayed on the filmed agreement. Jump cuts can skip unlocks and confirmation waits. Keep the payer, asset, amount and receipt for each payment visible. End on **Collected by treasury** for this mixed Fit. A separate two-person test can establish that the setup works before filming. [Customer rehearsal](../docs/E2E_GUIDE.md#5-exchange-ckb-for-test-cwbtc)

If fresh token liquidity is unavailable, film the provider’s real quote and mark the state **Quote only**. Then cut to the December 10 sequence below with the on-screen title **Archived operator-funded testnet exchange · December 10**. Its provider received gross and later sent the fee. Use that original wallet story on the voice track. If the visual needs a link between the two sequences, use the opening animation and identify it as a concept illustration. Keep the customer checkout proof and the archive’s receipts attached to their respective trades.

## December 10 archive shot list

| Shot | What to frame | What the viewer should understand |
| --- | --- | --- |
| The provider | Open **Menu → Currencies → Provider IFs**. Show which currencies the provider receives and releases, then its shared output capacity. | A provider can serve several routes from one inventory pool per output asset and set a fee up to 5%. |
| The choice | Tap **All provider IFs → Your requests** and open the fulfilled CKB-to-cWBTC quote. Hold on the input, output and **Provider fee · 0%**. | The requester wants test cWBTC. A provider offers it from funded inventory. The saved quote uses two price sources. |
| The agreement | Tap **Open your currency Fits**, then the **CKB to CWBTC** trade. Show both approvals and the gross, fee and net together. | The provider receives 110 test CKB gross, owes the 10 CKB success fee and keeps 100. The requester receives 0.00000321 test cWBTC. |
| The proof | Tap **View receipts**. Open the two payout entries labeled **Verified receipt**, then the separate 10 CKB treasury entry. Hold on the amount, asset and **Success / Paid** for each. | Fiber settled each payment between pre-funded testnet nodes. The provider authorized the fee after both people confirmed completion. |

Over the receipts, the narrator can say, “The requester wanted cWBTC. The provider wanted CKB. Fiber carried each payment from its own funded channel. Both confirmed the trade, then the provider paid the 10 CKB fee.”

Use a signed-in rehearsal participant before capture. Label the sequence **Archived operator-funded testnet exchange · December 10** and the token **test cWBTC · no monetary value**. Reopen the saved receipts for retakes. The personal-wallet sign-in flow belongs in its own shot. [Saved currency Fit](https://im-in-if-8lka.onrender.com/#currency-fits/af8f3f65-eaca-431a-ba0a-4bb3af952584) · [Payment evidence](../docs/evidence/CWBTC_REHEARSAL.md)

## Show the two-approval exchange in portrait

After the main room Fit, use a short insert if it fits inside the nine-minute cut. Show **Exchange**, the fixed payout or the customer’s **Minimum you receive**, then the customer’s and provider’s approvals. End on the two **Paid** payouts. The **Earned escrow fee** row is an accounting credit. The recording should show the amount that actually arrived in the receiving wallet’s **Can send** balance. [Verified standalone testnet order](../docs/evidence/held-currency-order-testnet-20261216.json)
