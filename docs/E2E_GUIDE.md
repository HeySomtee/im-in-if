# Test one trade from start to finish

[Open I’m In If](https://im-in-if-8lka.onrender.com). Use **desktop for the buyer** and **your phone for the seller**, signed into different participant accounts. On phones, **Menu** contains Trade rooms and My trades.

**Returning to a trade?** Open **My trades → History → Open trade**. For a paid agreement, select **Continue to payment → Open my payment wallet**. If your existing ticket shows **11 CKB approved** and **10 CKB Reserved on Fiber**, the remaining payout is **1 CKB**. Under **You pay**, choose **Check my payment receipt** first. If it reports a failed route, follow step 4.3 using that same invoice and the displayed 1 CKB. Keep the same browser profile on each device.

## 1. Get into each account

On the hosted app choose **Join or sign in**. A new participant enters one complete unused **Invitation code** and chooses **Join with invitation**. A returning participant chooses **Sign in with a recovery key** or **Sign in with a linked wallet**. If **My trades** already shows your offers, continue with that account.

Each admitted account gets its own in-app wallet in this browser. **Connecting an external wallet and adding funds are separate actions.** You can do the entire stationery trade without either.

## 2. Complete the free stationery trade

Start in the room where people published the items you want. On the home page, **Make an offer → Choose a room to see its items** also gets you there. Tap a name beneath an empty item field to select it. The down arrow opens the list, and **More room items** shows older names in busy rooms. You can also type to search or enter your own name.

| Who | What to do | What to look for |
| --- | --- | --- |
| Desktop | Choose **Make an offer**. In **I can give**, type **ntbk** and choose **notebook · Paper stationery**, quantity **3**. In **I want in return**, enter **pen**, quantity **1**. Choose **Choose a room → Create a room**. Give it a unique name, then **Create room and review offer → Publish offer**. | **Matched to notebook** confirms which item you chose. Try **Undo** before publishing to restore **ntbk**, then choose notebook again. |
| Phone | Open **Menu → Trade rooms**. Search for the room name and open it. Choose **Make an offer**. Under **I can give**, tap **pen** and set quantity **1**. Under **I want in return**, tap **notebook** and set quantity **3**. Choose **Review offer → Publish offer**. | The two item names are visible before typing. Both people can find **Review Fit** in their own **My trades** after publication. |
| Both | Choose **Review Fit**. On a small screen, **Review decision** takes you to the terms. Check the two transfers, then each choose **Approve exact transfers**. | After the second approval, both see the saved trade agreement. |
| Both | Exchange the items. **Confirm handover** takes you to the handover controls. Each selects **Confirm my exchange is complete**. | After both confirmations the trade shows **Exchange complete**. The record is in **My trades → History → Open trade**. No payment or fee. |

If your existing notebook offer says **2**, the notebook owner can open **My trades → Review change → Update my offer** after checking the proposed quantity. The other person gets the revised Fit in their own My trades.

## 3. Prepare wallets once for the paid checks

1. On desktop open **Connect wallet** (or your shortened address) and choose **UTXO Global Wallet**. On the phone open **Wallets** and choose **JoyID**. Use CKB testnet. Each person approves their own wallet prompts.
2. From the same menu choose **In-app wallet**. If prompted, select **Open wallet** (older passphrase wallets show **Unlock wallet**). Choose **Add funds**. In the funding tab, select the **Funding wallet**, enter the amount, then **Review transfer → Sign in my wallet**. Return to the in-app wallet tab. Alternatively, **Receive on-chain → Copy my address** gives the deposit address. Wait for **Available on-chain** to update.
3. In the in-app wallet check **Can send** and **Can receive** for the asset. For the ticket example below, the buyer needs **20 test CKB** of outgoing liquidity to cover the reservation and payout. The seller needs **10 test CKB** of incoming liquidity. Keep both wallets online. If you already have these amounts in ready channels, go straight to checkout.
4. If the wallet shows **Peer offline**, choose **Connect testnet peer**. If a channel needs funding, use **Open a payment channel** (or **Open another channel**), choose the asset and amount, then **Review channel funding → Commit …**. Commitment uses real testnet funds and requires peer acceptance. **Review channel request** shows a pending request. If you need receiving capacity, open **Arrange incoming capacity** in checkout and share your node ID with the pilot operator. Wait for the required direction to become available. [Pilot channel setup](WALLETS.md#fund-a-personal-payment-wallet)

## 4. Complete a paid ticket trade

1. As in step 2, publish two offers in the same room. The **buyer gives 20 CKB for 1 test ticket**. The **seller gives 1 test ticket for 10 CKB**. Both choose **My trades → Review Fit → Approve exact transfers**. Check the split before approving. The total is 20 CKB, the seller gets 10 and the success fee is 10.
2. Both open **Continue to payment → Open my payment wallet** from the agreement. The seller’s wallet prepares the receiving invoice. The buyer chooses **Review reservation → Reserve 10 CKB** and waits for **Reserved on Fiber**.
3. Buyer, under **You pay**, choose **Review payment → Pay 10 CKB**. Wait for **Payment proof verified**. If a payment is pending, **Check my payment receipt** reads its status. If Fiber reports a failed route, check the buyer’s **Can send** and the seller’s **Can receive** in their CKB channels. Keep both wallets online. Once both amounts cover the payout, use **Review payment** on the original invoice. A receipt check only reads its status.
4. After the ticket and payout have arrived, each chooses **Review completion → Confirm my exchange is complete**. Reopen the trade and check the **Exchange receipt** for the payout and **Collected by treasury** for the separate fee.

## 5. Exchange CKB for test cWBTC

Use the phone for the exchange view. The requester needs outgoing CKB and incoming cWBTC. The provider needs outgoing cWBTC and incoming CKB. The cWBTC channel requires the exact configured test token and CKB for its cell reserves. [Fiber’s cWBTC tutorial](https://www.fiber.world/docs/build/cwbtc-payment)

1. **Provider:** open **More → Currencies → Provider IFs → Your provider IF** (use **Menu** on a phone). Give the IF a name. Accept **CKB**, choose **CWBTC** as the output, enter available capacity and a fee (e.g. 1%), then **Review provider IF → Publish provider IF**.
2. **Requester:** find that provider in **Provider IFs**. Enter **100** under **Amount in CKB** and choose **Review a quote**. Check the quoted cWBTC and the total CKB including the extra 10 CKB success fee. Tick the reservation acknowledgement, then **Reserve this capacity → Prepare a currency Fit → Direct currency exchange → Prepare exact Fit**.
3. **Both:** open the trade in **Currencies → Currency Fits**. Check the transfers and choose **Review my decision** if you need to jump to your controls. Tick the exact-terms acknowledgement and select **Approve my exact terms**. Then **Go to payments → Open my payment wallet**.
4. **Requester:** reserve the fee. **Both:** pay your own outgoing invoice, check the incoming payment, then confirm completion as in step 4. The finished receipt has **two distinct payouts and one collected CKB fee**. The cWBTC quantity changes with the quote. Each leg settles separately.

**If you get stuck**, send the step number, which person you were using, and the status under the relevant payment. Keep invitations and recovery keys private. [Optional checks and archived receipt](E2E_DETAILS.md)
