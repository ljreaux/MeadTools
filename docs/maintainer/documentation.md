# Update MeadTools Docs

Docs change in the same PR as the behavior they describe. These docs build from Markdown in this repository with `npm run docs:build`. You don’t need the app or a database.

## Which section

| Section | Folder | Written for | A page should answer |
| --- | --- | --- | --- |
| User Guides | `docs/guides/` | Brewers | How do I get this batch done, and what do I do when something goes wrong? |
| Developer Docs | `docs/developer/` | Contributors | Where is the code, how does it work and how do I change it safely? |
| Maintainer Docs | `docs/maintainer/` | Whoever runs releases and support | What are the steps, how do I know it worked and what do I do if it didn’t? |

The recipe-building chapters are MDX in `apps/web/content/recipe-building/`, shared with the website. Edit them there.

Everything else under `docs/` is one of:

- `docs/plans/`: work in progress
- `docs/releases/`: monthly release records, a path the release scripts depend on
- `docs/archive/`: past plans, test runs and decisions ([Past records](records.md))
- `docs/database/`: the generated ERD
- `docs/handbook/`: the reader’s build scripts

`npm run docs:check` fails if a Markdown file anywhere else under `docs/` isn’t registered in the catalog. There are no loose files.

## How to write a page

**User Guides follow a real batch.** Walk through something a brewer actually does, like a one-gallon traditional, a fruit mead that gets backsweetened, or bottling day, using realistic numbers and the app’s real control labels. Explain why a step matters when it isn’t obvious. Put troubleshooting at the bottom, not in every step. Reference pages (calculators, the brew tracker stages) are fine for looking things up, but link them from a walkthrough.

**Developer Docs explain the code as it is now.** Name the files and functions, show a real snippet where it helps, describe the flow of one request, then give the steps and test commands for making a change.

**Maintainer Docs are procedures.** Use numbered steps, exact commands and PR text, and say what to check afterward.

**Leave out:**

- Issue numbers, dated test results and “verified on October 25” notes. Those go in the PR or [the archive](records.md). `docs:check` flags issue references like `#123` and full dates in reader pages.
- How the code got this way (“after the extraction”, “during the migration”). Describe it as it is.
- Lists of things to check that only point to other docs.
- Private config, real user data, tokens and screenshots that show them.

Check every label, path and command against the code before writing it down.

## Make a change

1. Find the page with **Source** at the top of it, or in the [Git index](../README.md).
2. Edit it and run `npm run docs:dev`. Open `docs/handbook/index.html` and refresh after each save.
3. Run `npm run docs:check`. It checks links and headings, that `npm run` commands exist, that `meadtools.com` links in guides point to real pages and that new routes or screens map to a review area.
4. Check the page in light and dark mode, at phone width and with a search phrase someone would actually type.

## Add a page

1. Write it with one `#` heading and `##` sections, and use relative links.
2. Register it in `docs/handbook/catalog.mjs` with a stable ID, its group and two or three related page IDs. The ID becomes the URL fragment, so keep it if you rename the page.
3. Add it to the matching topic in the same file so release reviews pick it up.
4. Add code links for it in `docs/handbook/audit.mjs`.
5. Run `npm run docs:index` to regenerate [docs/README.md](../README.md), and commit the result.

## Review everything

`npm run docs:audit` builds `docs/handbook/audit.html`, a checklist of every page with links to its source and code. Mark pages as you go and export the checklist as Markdown, since progress is saved only in that browser. A **Reviewed** mark applies to the version you read.

## What gets published

The build includes the registered pages, the recipe chapters, the API operation list and the [ERD viewer](../database/erd.html). Other repository links point to GitHub. Anything you register is public, so don’t register archive records, unreleased plans or internal setup details.
