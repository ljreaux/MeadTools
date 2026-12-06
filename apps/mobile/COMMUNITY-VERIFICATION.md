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
- Opening another brewer's recipe still shows the "unavailable" screen; the
  public recipe page is [#636](https://github.com/ljreaux/MeadTools/issues/636).
- On iOS, changing the text size while the Public list is open left the rows
  already on screen at the old size until the list was reopened (seen once
  before the mugs started following text size; not rechecked).
