# Build MeadTools Docs

Run `npm ci --legacy-peer-deps` once from the repository root. The reader uses the existing React Markdown, GFM and Lucide dependencies. It needs no credentials, application server, separate lockfile or database.

| Root command | Result |
| --- | --- |
| `npm run docs:build` | Builds a portable reader in `docs/handbook/index.html` and the static site in `docs/handbook/dist/`. |
| `npm run docs:dev` | Rebuilds local HTML on edits. Open the file and refresh after saving. Stop with Ctrl+C. |
| `npm run docs:index` | Regenerates the tracked Git navigation in [docs/README.md](../README.md). |
| `npm run docs:check` | Checks the catalog, sources, Git index, links, article rendering and impact rules. |
| `npm run docs:audit` | Opens no servers. Builds `docs/handbook/audit.html` with the full page checklist, local sources and implementation links. |
| `npm run docs:review -- BASE HEAD` | Compares two commits and writes `docs/handbook/review.html` with changed files and an exportable checklist. Run from the candidate checkout. |

Follow [the authoring workflow](../maintainer/documentation.md). The three sections share one search index. The recipe articles reuse the web MDX sources and their Delle chart. The API page reads the generated OpenAPI file. The logo and colors come from the app and shared design tokens. Keep `erd.html` beside `index.html` when sharing the portable build. The viewer is copied directly from [the generated database artifacts](../database/README.md).

## Review the whole collection

Open `audit.html` locally. Check each guide against the linked code and tests. Use **Revise** for a concrete discrepancy and **Check live** for claims that depend on deployment, store availability or client behavior. Export Markdown for a durable copy of your notes. Browser storage is local to this file and browser. Decisions persist by source path, so revisit changed pages after a rebuild. Add code references in `audit.mjs` for new articles and extend its companion list for new repository collections. The audit includes repository Markdown and MDX alongside the published articles. It skips third-party agent skills, ignored files and machine-only notes.

## Hosting

The separate Vercel project `meadtools-docs` connects to this GitHub repository. Branch pushes (including `preview`) and pull requests get preview deployments. The build rejects production deployments without a `main` Git ref. After the initial manual upload of the verified static files, only `main` publishes to [docs.meadtools.com](https://docs.meadtools.com/). Keep the production branch set to `main` and leave the web app’s deployment settings alone.

| Vercel setting | Value |
| --- | --- |
| Framework and Node | Other, Node 22 |
| Root directory | `docs/handbook`, with files outside the root included for the build |
| Install | `cd ../.. && npm ci --legacy-peer-deps --ignore-scripts` |
| Build | `cd ../.. && npm run docs:build` |
| Output | `dist` |

Vercel builds from Git. The independent **Verify MeadTools Docs** check tests the same build and uploads a downloadable copy for review. Only the reader, ERD and two icons belong in the output. Keep the local audit, release review and credentials out of it. The project uses [its own headers](vercel.json) so preview hosts send `X-Robots-Tag: noindex`. The web app’s crons and rewrites stay in the web project.

The reader has one canonical URL and one sharing card. Fragment links keep search, the API and all chapters portable in a single file. Crawlers see the overview. Individual chapters do not have independent search listings.

### Verify a deployment or roll back

1. Check the preview home page, search, a recipe chapter, `/#api`, table search in `/erd.html` and a maintainer page. Check the preview response headers on both HTML files.
2. In the docs project’s **Domains** page, look for **Valid Configuration**. To check the recommended CNAME for the `docs` record, run `vercel api /v6/domains/docs.meadtools.com/config` and look for the first entry in `recommendedCNAME`. Compare it with `dig +short docs.meadtools.com CNAME`.
3. Verify the reader and ERD over HTTPS on the custom domain and follow the web app’s Docs menu link. Keep the domain serving the reader before releasing any web navigation changes.
4. If a deployment breaks, roll the docs project back to the last verified production deployment.
