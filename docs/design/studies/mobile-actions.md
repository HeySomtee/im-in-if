# Choosing an exchange on a phone

Someone opening a listing needs to choose a currency exchange, a room Fit or a price watch before entering the amount. At 390 px the three controls had 93 px each and no horizontal padding. At 320 px the provider directory also overflowed the screen by 3 px.

The exchange panel now uses full-width radio rows with a distinct symbol and a selected dot. Short currency and pricing options use the width of their panel. All four currency destinations stay visible on a narrow phone. [Shared actions](../agent-library/components.md) use red with a specific verb for interruptions such as pausing requests. Reopening stays neutral.

## Release check

Use two isolated accounts. Create a listing offering CKB and test cWBTC. On the second account switch between all three purposes by clicking the labels and using arrow keys. Check the selected dot, visible focus and the form that follows. On the first account pause and reopen the listing. The red treatment belongs only to the pause action.

The local Edge run covered 320, 360, 390, 430, 480, 768 and 1366 px. It included the landing page, rooms, room creation, offers, proposals, trades, account, wallet entry, rates, directory, listing editor, both listing views, requests and currency Fits. The test checked horizontal overflow, button bounds and phone control heights. The order journey used controlled prices and isolated storage. No funded transfer, physical phone or assistive-technology session was part of this visual check.
