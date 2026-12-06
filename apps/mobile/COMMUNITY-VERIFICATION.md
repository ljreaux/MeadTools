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
