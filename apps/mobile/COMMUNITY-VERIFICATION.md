# Mobile community verification

Tracks [#558](https://github.com/ljreaux/MeadTools/issues/558).

## Browse and search public recipes ([#635](https://github.com/ljreaux/MeadTools/issues/635))

December 6, 2026. Tested the native Expo development clients on the Android
emulator (`Medium_Phone_API_36.1`) and the iPhone 17 Pro Simulator, signed in
to a local test account against the local development server and database
(1,103 public recipes). The local web app's Public Recipes page was open in a
desktop browser for comparison.

| Check | Result |
| --- | --- |
| Mine and Public switch | Pass on both. **Recipes** shows a Mine / Public switch above the list; Mine keeps the account's recipes with search and sort, and Public lists everyone's public recipes. |
| Same list as the web | Pass on both. The first rows matched the web's Public Recipes page: names, brewers, OG and FG (the web now reads OG and FG through the same shared helper). The count reads **1,103 public recipes**. |
| Rating mugs | Pass on both. **Key Lime Pie** by larry_r (one 5-mug rating) shows five filled mugs and **(1)**; recipes without ratings show empty mugs and no count. VoiceOver/TalkBack labels read "Average 5.0 out of 5 from 1 rating" or "No ratings yet". |
| Search | Pass on both. Search runs on the server by recipe name or brewer after a short pause. iOS: "lime" gave 9 matches and "lime pie" 2. Android: "key lime" gave 3 matches, the same as the API. |
| No matches | Pass on iOS. A search with no results showed **No public recipes match your search.** and **Clear search**, which restored the full list. |
| Load more while scrolling | Pass on both. Pages 2 and 3 loaded as the list scrolled (seen in the server log); the search box and count stayed pinned at the top. |
| Offline, Android | Pass. In airplane mode a new search showed **Could not connect. Check your connection and try again.** with **Try again**; back online, Try again loaded the 3 matches. |
| Dark mode and largest text | Pass on both. Rows, the switch and the search box follow dark mode; at the largest text sizes, names wrap to two lines, OG and FG wrap below the mugs, and the mugs grow with the text (up to twice their size). |
| Cover thumbnails | Pass on both. The local database had no recipe covers, so two test covers were uploaded from the local web app's cover dialog to two public recipes (a landscape JPEG and a portrait PNG; the account had a temporary manual Premium membership, removed afterwards). After a refresh, both rows showed their covers cropped square beside the name, matching the web's Public Recipes cards; rows without a cover keep the text at the left edge. The server log showed Mobile reading `cover?public=true` and `images/{id}?public=true&variant=thumbnail`. While the cover requests were still loading, the rows showed an empty tile of the same size. The covers stayed readable after the membership was removed. |

Not covered:

- A cover on another account's public recipe: both test covers belong to
  the signed-in account. The list reads every cover with `public=true`, the
  same request it would send for another brewer's recipe.
- Opening another brewer's recipe: covered by
  [#636](https://github.com/ljreaux/MeadTools/issues/636) below.
- On iOS, changing the text size while the Public list is open left the rows
  already on screen at the old size until the list was reopened (seen once
  before the mugs started following text size; not rechecked).

## View a public recipe ([#636](https://github.com/ljreaux/MeadTools/issues/636))

December 6, 2026. Same setup as #635: both development clients signed in to a
local test account, against the local development server and database. Two
recipes from other accounts were used: **Mobile Recovered** (public, no public
username, with a test cover) and **Avalon's Oath** by BraveNewTarkil (public,
no cover). The local web app's recipe page was open for comparison.

| Check | Result |
| --- | --- |
| Public view | Pass on both. Another account's public recipe opens read-only: name, "by BraveNewTarkil" (or **by Anonymous** when the brewer has no public username), the rating mugs, then **Save a Copy of this Recipe** and **Create brew**. Edit, PDF and the owner's cost card are not shown; the issue keeps PDF print and share on owned recipes, and the server's PDF route only serves the owner. |
| Same values as the web | Pass on both. iOS, Mobile Recovered: OG 1.101, FG 0.996, 13.98% ABV, finished 0.996, 6.039 gal, the same as the web. Android, Avalon's Oath: 1.231 gal, OG 1.093, FG 0.996, finished (backsweetened) 1.014, 10.16% ABV, matching the web page's recipe PDF. Ingredients, nutrients, stabilizers, additives and notes all show. |
| Cover | Pass on iOS. Mobile Recovered shows its cover banner; the server log showed `cover?public=true` and `images/{id}?public=true`. Avalon's Oath has no cover and shows none. |
| Shared cost totals | Pass on iOS. With the owner's **share cost summary** turned on for the test (turned off again afterwards), the recipe showed the shared cost card read from `costs?public=true` (**No priced ingredients**, Incomplete, with the help text, since the owner has no prices). With it off, no cost card shows. |
| Save a copy | Pass on both. **Save a Copy of this Recipe** opens the builder as **Recipe copy**, with a card saying it is an unsaved copy of a recipe by the brewer (or Anonymous) and that edits stay on the device; the results match the original. On iOS, **Save** opened the save form with the recipe's name; saved as private, the copy opened as the account's own private recipe (with Edit and PDF), saved to the account (seen in the database). |
| Create brew | Pass on both. **Create brew** opens the new-brew screen at the confirm step, **Create a brew from Avalon's Oath.**, with the name filled in. iOS: **Start** created batch 1 for the signed-in account (seen in the database) and opened the brew. Android: **Cancel** went back to the recipe. |
| Private recipe | Pass on iOS. Opening another account's private recipe by link shows **This recipe is private or no longer available.** |

Checks: Mobile tests (199), Mobile typecheck and lint, i18n tests, `@meadtools/api-client` tests (46) and typecheck, and the iOS and Android exports all pass.

Not covered:

- Shared cost totals with priced ingredients: the test owner has no
  inventory prices. The card uses the same totals as the owner's cost card.
- Ratings, public brews and comments on the recipe page are
  [#637](https://github.com/ljreaux/MeadTools/issues/637) to
  [#639](https://github.com/ljreaux/MeadTools/issues/639).

## Public brews on a recipe ([#637](https://github.com/ljreaux/MeadTools/issues/637))

December 6, 2026. Same setup as #635 and #636. **First Traditional Mead** by
oziggle (public, one public brew, **First Mead - Guy/Owen**) was compared with
the local web app's recipe and public brew pages. For photos, one of the test
account's own brews on its public recipe was made public for the test, given a
test photo as its cover from the Mobile owner's Photos section, then put back
afterwards (private again, photo removed, no cover).

| Check | Result |
| --- | --- |
| Public brews section | Pass on both. After the recipe's other cards, **Public brews** with the web's description lists each shared brew with its name, stage and brewer (**First Mead - Guy/Owen**, "Complete · by oziggle"). A cover column appears only when some brew has a cover, as on the web. |
| Shared brew page | Pass on both. The row opens **Shared brew**, read-only: name, stage, **Read only**, "by oziggle", start date and batch, and **Recipe: First Traditional Mead**, which goes back to the recipe already open (Android kept its scroll position). No add entry, stage, settings or photo controls. |
| Timeline | Pass on both. Stage changes, packaging (3.75 L · 5 packages), volume, tasting notes and readings, newest first, in the same wording as the owner's timeline. |
| Charts | Pass on both. The manual readings chart shows SG and °C, with the original and final gravity marks. **Wireless hydrometer readings** says no readings are associated with the brew, as the web does: the server never shares wireless readings on a public brew (it always returns none). |
| Details | Pass on both, the same as the web: batch #1, Jul 14, 2026 7:23 AM to Oct 5, 2026 11:11 PM, 3.75 L, latest gravity 1.002, 33 entries; recipe estimated OG 1.088, estimated FG 0.996, OG 1.088, FG 1.002, 11.37% ABV, 5.00 L. No cost card, since the owner does not share cost totals. |
| Photos | Pass on iOS. The brew's cover shows as a banner under the header, and the Photos tab lists the photos with **Current cover** under the cover, with no add-photo controls; opening a photo shows only **Close**. The server log showed `cover?public=true` and `images/{id}?public=true`. Android: a brew without photos shows **No photos yet.** and no controls. |
| Unavailable brew | Pass on both. An unknown brew id on a public recipe shows **Brew unavailable** at once (one request; a 404 is not retried). The test brew, once private again, shows the same message on Android. |
| Private brews and private recipes | Pass on the server. With the test brew public on a private recipe, and then private on a public recipe, the public brew list the Mobile section reads came back empty and the brew read returned 404 (checked against the local API directly). On a device, only the private-brew page was seen (above). |

Checks: Mobile tests (203), Mobile typecheck and lint, i18n tests, `@meadtools/api-client` tests (49) and typecheck, and the iOS and Android exports all pass.

Not covered:

- The web's read-only **Brew tracker** stage panel on the public brew page
  is not part of #637's scope and is not on Mobile.
- A wireless readings chart with data: the server returns no wireless
  readings for public brews, so only the empty message can show. The chart
  reuses the owner's chart; its temperature unit choice has a unit test.
- Photos stored by Production show **Try loading again** locally, because the
  local server cannot reach Production photo storage (503); a photo uploaded
  locally loads.
- Opening a `meadtools://recipes/{id}` link while a different recipe was
  already open in the Recipes tab showed the open recipe (seen once on iOS
  during this test; the shared brew's recipe link was not affected).

## Ratings ([#638](https://github.com/ljreaux/MeadTools/issues/638))

December 6, 2026. Same setup as #635 to #637. Both development clients were
signed in to the same local test account; the local web app was signed in to
a second local account. **First Traditional Mead** by oziggle (public, no
ratings, recipe activity emails off) was rated, and the test ratings were
deleted afterwards so the recipe has no ratings again.

| Check | Result |
| --- | --- |
| Rating card | Pass on both. Under the recipe's mugs, **Leave a rating** with "Choose 1 to 5 mugs, then save. You can change your rating later.", five mugs and **Save rating**, which stays disabled until a different rating is chosen. |
| Rate | Pass on iOS. Choosing 4 mugs and saving showed **Saving rating…**, then **Thanks for your 4 mug rating.**; the recipe's mugs changed to 4.0 with **(1)** and the card to **Your rating**, "You rated this recipe 4 mugs. Choose again to change it." The database had one rating of 4 from the account. |
| Change a rating | Pass on Android. The rating saved on iOS showed as selected. Changing it to 2 mugs kept the count at **(1)** and moved the average to 2.0 (the database row was updated, not added). |
| Same values as the web | Pass. The web recipe page read "Average 2.0 out of 5 from 1 rating". After the second account rated 5 mugs on the web ("Average 3.5 out of 5 from 2 ratings"), Mobile read **Average 3.5 out of 5 from 2 ratings** with the account's 2 mugs still selected. |
| Offline, Android | Pass. In airplane mode, saving 4 mugs showed **You're offline. Connect to save your rating.** and kept the 4 mugs chosen; back online, **Save rating** saved it and the average read 4.5 from 2 ratings at once. |
| Owner | Pass on iOS. On the account's own public recipe the mugs show the average (4.0, **(1)**, as on the web's owner page) and there is no rating card: owners don't rate their own recipes. |
| Screen readers | Pass on Android (accessibility tree read with uiautomator): each mug is a radio button labelled "1 mug" to "5 mugs", the account's rating is checked, Save is disabled until the choice changes, and the recipe's mugs read "Average 3.5 out of 5 from 2 ratings". The success message is sent as a screen reader announcement and sits in a polite live region. iOS uses the same roles and labels. |

Checks: Mobile tests (205), Mobile typecheck and lint, i18n tests, `@meadtools/api-client` tests (50) and typecheck, and the iOS and Android exports all pass.

Not covered:

- VoiceOver and TalkBack were not run with the screen reader on; the
  Android accessibility tree was checked instead, and iOS shares the same
  roles, labels and states.
- A group label for the five mugs: React Native does not expose a label on
  a container that is not itself focusable, so the card's heading and hint
  give the mugs their context instead.

## Comments and the visibility check ([#639](https://github.com/ljreaux/MeadTools/issues/639))

December 6, 2026. Same setup as #635 to #638: both development clients were
signed in to the same local test account (public username larry_r), and the
local web app to a second local account with no public username. Test
comments went on **First Traditional Mead** by oziggle (public, recipe
activity emails off) and were deleted afterwards, so the recipe has no
comments again and no activity rows were written.

| Check | Result |
| --- | --- |
| Comments card | Pass on both. Below Public brews, **Comments** with **Show comments (N)**, N being the number of top-level comments, as on the web. Opening it shows Oldest / Newest, Write / Preview, a `0/2000` counter, **Post** (disabled until there is text) and **Be the first to comment.** Opening it reloads the list, so comments posted elsewhere show at once. |
| Markdown and spoilers | Pass on iOS and the web. A comment with bold, italic, a bulleted list, inline code, a link and a `\|\|spoiler\|\|` previewed the same as it posted. Mobile and the web render it the same. As on the web, a spoiler shows as a solid bar about as wide as the hidden words until tapped (checked on iOS and Android); the hidden words are not in the text, so a screen reader reads nothing there. With a screen reader on, **Show spoilers** / **Hide spoilers** under the comment toggles them instead. Links open only for http, https and mailto. Raw HTML is not rendered, as on the web. |
| Replies across apps | Pass. The web replied to the iOS comment; Android showed the reply (strikethrough kept, signed **Anonymous** as on the web, since that account has no public username) and replied to it; iOS replied to Android's reply. A third-level reply has no **Reply** action, matching the web's three levels. **Show replies (n)** / **Hide replies** and the indented threads match the web. |
| Edit | Pass both ways. Android edited its reply (the edit box keeps Write / Preview and the counter; **Save** stays disabled until the text changes); iOS and the web showed the new text with **(edited)**. A comment edited on the web showed on Android with the new text and **(edited)**. Edit and Delete appear only on the account's own comments. |
| Delete | Pass both ways. iOS asked **Delete comment?** ("Your comment will be replaced with a note that it was deleted. Replies stay.") and showed **Deleting…**; iOS and the web then showed the **Deleted** tag and **This comment was deleted by the author.** with no actions. A reply deleted on the web (the web does not ask first) showed the same on Android, with its own replies still reachable. |
| Sort and load more | Pass on Android, with 21 temporary comments added in the database and removed afterwards. **Newest** put the newest comment first; the first page held 20 comments, then **Load more comments** loaded the rest and disappeared. The server used to skip one comment at each page boundary; with the fix in `apps/web/lib/comment-page-cursor.ts`, five temporary comments (two with the same time) paged two at a time from the local server came back once each, in both orders. |
| Formatting buttons | Pass on iOS and Android. In Write mode the web's eight buttons sit above the box in one row: Bold, Italic, Quote, Numbered list, Bulleted list, Link, Code and Spoiler (SF Symbols on iOS, Material icons on Android, labelled for screen readers). They edit the draft as the web's do: with nothing selected Bold inserts `**text**` with *text* selected to type over (iOS), Bulleted list turns the line into `- Try **bold**` and selects it (iOS), Italic inserts `*text*` (iOS), and Spoiler wraps the cursor in `\|\|spoiler\|\|` and typing replaces the placeholder (Android, 7 of 8 tries, mid-word and after a space). Once, right after the keyboard opened, Android lost the two letters before the cursor (`Ends wi\|\|twist\|\|`); it did not happen again in the next seven tries. |
| 2,000 characters | Pass on iOS. A 2,042-character draft turned the counter and box red (**2042/2000**), showed **Comments can be up to 2000 characters.** and kept **Post** disabled. Long drafts scroll inside the box, which stops growing at 240 points, so the counter and buttons stay in reach. |
| Offline, Android | Pass. In airplane mode, **Post** showed **You're offline. Connect to save your changes.** and kept the draft; nothing was saved. The message clears once the draft changes. |
| Owner | Pass on iOS. The account's own public recipe (**Oxebar KLP**) shows its three comments: the account's own with Reply, Edit and Delete, and two deleted by another account as placeholders, as on the web's owner page. |
| Recipe visibility, set on Mobile | Pass. Turning on **Private Recipe?** in the iOS recipe builder and saving removed Public brews and Comments from the recipe page; the second account's web page no longer opened the recipe (403). Turning it off again brought both back on Mobile and the web. The rating summary on the owner's page is unchanged by this slice. |
| Recipe visibility, set on the web | Pass on Android. After the second account made its public recipe private on the web, Android showed **This recipe is private or no longer available.** (after briefly showing the copy it had loaded a minute earlier, as for any recipe); made public again, the recipe showed with Public brews and Comments. |
| Brew visibility, set on Mobile | Pass. Turning on **Public brew** in the iOS brew settings for a brew of the account's public recipe listed it under that recipe's Public brews on Android ("Hydromel Test 65F", Planned, by larry_r) and in the web's list; turning it off removed it from both. |

Every visibility change above was put back afterwards (both recipes public
with activity emails off, the brew private).

Checks: Mobile tests (219), Mobile typecheck and lint, i18n tests, `@meadtools/api-client` tests (51) and typecheck, web tests (285) and typecheck, and the iOS and Android exports all pass.

Not covered and follow-ups:

- Moderation (reporting and hiding comments) stays on the web.
- VoiceOver and TalkBack were not run with the screen reader on, and the
  comment section's accessibility tree was not read; the actions use button
  roles and labels such as "Reply to larry_r" and "Edit your comment", and
  **Show spoilers** appears only while a screen reader is on.
