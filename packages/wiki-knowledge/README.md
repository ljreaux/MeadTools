# Wiki search catalog

`data/meadtools_wiki_index.json` is a reviewed, bundled search catalog. Search
matches its titles, summaries, categories, and keywords. It does not search the
live wiki or store article bodies. `fetchWikiPage` separately retrieves live HTML
from the selected wiki URL.

## Refreshing the catalog

Refresh when pages are added, renamed, removed, or substantially change subject:

1. Start at <https://wiki.meadtools.com/en/home>. Review its linked English pages
   and their linked pages, including the recipe and book pages under the
   historical recipes index.
2. Fetch pages and follow redirects to confirm their current `/en/` URLs. Check
   actual content; a link alone does not establish that a page exists. Exclude
   unavailable pages and editor, login, external, or other non-article links.
3. Update titles and concise routing summaries, preserving useful subject
   keywords. Historical sources belong in `Recipes` / `Historical`; describe
   them as historical sources rather than standardized modern instructions.
   Keep limitations such as dated nutrient schedules or guideline editions
   explicit. Do not copy full articles into the catalog.
4. Update related-page URLs and the typed references in
   `../recipe-agent/src/mcp-guidance.ts` when their targets change.
5. Set `generated` to the review date and describe the actual `crawl_scope`.
   Only set `source_revision` if the source supplies a verifiable revision.
6. Update catalog expectations and run `npm run test:wiki-knowledge` and
   `npm run test:recipe-agent` from the repository root.

The December 19, 2026 review includes 131 live pages: the existing catalog with
current paths, the priming guide, the historical introduction, and its 57 linked
recipe/book pages. The unavailable competition, barrels, and fruit guides were
removed. Several links in the wiki itself still point to unavailable pages;
those are not search candidates.

Catalog edits take effect after the consuming application is rebuilt and
deployed. Article content changes are read on the next page fetch.
