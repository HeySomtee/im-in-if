# I’m In If · Quest 3 draft

**For the entrant to review before submission.** The four headings follow [CKBoost](https://ckboost.netlify.app/campaign/0x279c0e333974713deec12ddb210bb787ae07ae54b884cbc141d26fe9f03ca450). Confirm judge access to the code and edit in your own voice. The [checklist](HACKATHON.md) tracks what remains.

## 1. Project pitch

Four people are 51 CKB short of making a laptop trade work. A repair shop wants the spare dock, so its offer can close the gap. I built I’m In If so used electronics buyers, sellers and repair shops can combine offers, approve exactly what each person gives and gets, and pay through Fiber.

## 2. Demo video

[Watch I’m In If](https://im-in-if-8lka.onrender.com/demo/) (revised film, about 6:04). At **00:53**, Daniel wants to pay in CKB for a ticket. Amara wants test cWBTC. Tobi takes 10 CKB from Daniel and sends 0.01 test cWBTC to Amara. Fiber holds a separate 1 CKB fee until both payouts are verified and all three confirm. The handover was staged. The payments ran on public CKB testnet using the project’s own test wallets.

Open [Payment proofs](https://im-in-if-8lka.onrender.com/demo/#payments) to check the two payouts and fee. The fixed-price escrow exchange and confirmed 234 CKB wallet deposit are separate demonstrations. This draft describes the revised film and does not reproduce the submitted CKBoost answers.

## 3. Hosted demo (or interface) and testing instructions

[Try the laptop trade](https://im-in-if-8lka.onrender.com/#rooms/exchange) on desktop or phone. No sign-in or wallet needed.

1. Find the 51 CKB gap. If you’ve tried it before, choose **Reset example**.
2. Select **Connect final offer**. The repair shop takes the dock, closing the gap.
3. Select **Review example Fit**. Five offers now work together. Check the 1,201 CKB total, 1 CKB fee and 1,200 CKB that Jules would receive.

This example uses sample offers and the real matching logic. Practice participants can’t approve or send money. Each person trading on the hosted testnet needs a separate invitation.

In a paid room Fit, participants approve the amounts first. Wallet funding happens on CKB. Fiber routes payments through funded channels and holds the success fee until payouts are verified and everyone confirms completion. Each payment has its own receipt. People confirm physical handovers themselves.

[Source and testing guide for authorized judges](https://github.com/HeySomtee/im-in-if/blob/main/docs/REVIEW_GUIDE.md)

## 4. What works now and what comes next

I built this solo for the hackathon (team name N/A). I’m @0xTonraq on X and @Somteexx on Telegram. I used AI to help develop and document the app.

People can post a conditional offer, called an IF, for free. They can write it themselves or edit an AI draft. The app looks for a group of compatible offers, called a Fit. Participants can counter, approve, trade goods or settle the money involved. Barter is free. A completed Fit with a qualifying CKB payout earns the app 1 test CKB.

For currency-only orders, customers can set exact terms or a minimum at market price. A provider supplies the other currency. A hosted service controls the test deposits and pays each side separately through Fiber. I verified a fixed exchange on CKB testnet with two deposits and two payouts. Test cWBTC has no monetary value. USDT and USDC are quote-only. The payments can fail separately, and a browser wallet must be reachable to receive.

**Testing since Quest 2.** While testing on my own phone and desktop, I had to guess whether to add the fee. For a 1 CKB payout, the form now shows the 1 CKB app fee and 2 CKB total before approval. I also separated incoming orders from my own exchanges and made receipts dismissible so I could see my balances. I have no outside user feedback yet.

**First customers.** [IVOLTE](https://www.ivolte.com/swap) already takes device trade-ins over WhatsApp. My question is how often a shop could save a lost sale by bringing in someone who wants just one part. I’d start with three Lagos repair shops, invite their usual customers into a room for a stalled trade and count completed deals and repeat use without rewards. Demand and willingness to pay are unproven.

**Next.** I’d improve recovery after interrupted payments, then test interest in paid after-hours receiving and translation for shops. Before handling real value I’d need independent security and custody reviews, legal advice and evidence that fees can cover operating costs.
