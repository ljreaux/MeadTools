# A documentation home for MeadTools

> Original audit and proposal, retained as history. The adopted design uses one site with [three sections](../../../README.md). Follow the [current workflow](../../../maintainer/documentation.md). Inventory paths refer to the baseline.

**Proposal for review · Baseline `01b0cb8d` · December 19, 2026**

Start with a task a brewer needs to finish. Give the engineer changing that feature a direct path to its rules, implementation and tests. Keep the evidence from past releases available without making readers sort through it to find today's answer.

**First milestone** — Fix the two misleading READMEs, add a navigable index, and prove the entire editing and reading experience with offline gravity logging. Leave the files in place while the navigation improves. Expand only once a contributor can find, edit and verify that example in one PR.

[File-by-file migration inventory](inventory.csv) · [Reader design](#reading-experience) · [Example pages](#one-feature-three-answers) · [Editing workflow](#how-a-change-stays-current) · [Delivery sequence](#delivery-sequence)

## What the repository shows

The baseline covers 1,891 tracked paths, three app workspaces and 16 shared packages. I inventoried every tracked Markdown and MDX file, checked relative links and reviewed app routes, workspace boundaries, scripts, CI, recent changes and representative implementations. This is a structural audit with targeted fact checks. Production availability, external backlinks and the accuracy of every paragraph still need verification.

| Finding | Consequence and first correction |
| --- | --- |
| 147 documents, including 99 under `docs/`. Of those 99, 69 sit directly in the folder, 30 start with `chatbot-` and 14 with `mcp-`. There is no docs home. | Build navigation by reader and task. Put dated experiments behind an explicit history filter. |
| 41 of 99 have no incoming relative Markdown link in this scan. | Add a way in for each live page. Check consumers before retiring anything. The scan found no missing local target among the simple links it checked. |
| The [root README](../../../../README.md) clone directory and next command disagree. Its workspace overview skips Mobile and it describes a single MDX page. | Give the clone an explicit destination. Show all three apps, their commands and a link to contribution rules targeting preview. There are ten MDX files, eight for recipe math and two explicitly imported [legacy releases](../../../../apps/web/app/[locale]/release-notes/[slug]/page.tsx). |
| The [mobile overview](../../../../apps/mobile/README.md) calls entries and sync future work. The [outbox tests](../../../../apps/mobile/test/entry-outbox.test.ts), [delivery states](../../../../apps/mobile/src/outbox/timeline-delivery.ts) and [device evidence](../../mobile/OUTBOX-VERIFICATION.md) tell a different story. | Replace this claim immediately. Separate implementation on the branch from store availability. The 14 mobile verification files contain useful scenarios and dated outcomes that need different homes. |
| [Inventory import](../inventory-spreadsheet-import-export.md) describes implemented functionality under plans. The [API contract guide](../../../developer/api-contract.md) opens with feature changes and runs to 520 lines. | Extract tasks, access rules and failure behavior. Keep the API authoring procedure easy to reach. Use generated schemas for field lists. |
| 77 web page files, 121 API route files and 71 mobile app TSX files including layouts. Only three shared packages have READMEs. | Use a feature map and a workspace responsibility table. File counts are scope signals, not counts of features or public endpoints. Avoid creating 13 empty package READMEs. |

**Inventory method.** The CSV records one row per tracked `.md` or `.mdx` at the baseline. Inbound counts are occurrences of simple relative inline links from other Markdown files, resolved from each source directory, ignoring fragments. They exclude code imports, bare paths, reference links, external URLs and dynamic routes. Zero is a prompt to investigate. Classifications are proposed at the file or family level. Review individual content before moving it.

| Proposal | Files | What happens |
| --- | ---: | --- |
| Keep | 62 | Keep a canonical source, review accuracy and link it where appropriate. Tool instructions keep their special locations. |
| Archive candidate | 32 | Verify open work, promote lasting decisions and regression tests, retain the dated record. |
| Extract | 22 | Separate repeatable QA steps and fixtures from one-time results. |
| Split | 18 | Separate reader tasks, engineering rules and outstanding plans. |
| Investigate | 10 | Verify audience, route use, rollout status and dependencies with the maintainer. |
| Rewrite | 2 | Correct the root and mobile entry points before migration. |
| Generated | 1 | Link the database dictionary and viewer. Change the generator if necessary. |

Treat this folder as a migration worklist. During execution add destination link, reviewer, status and migration PR to each row. At completion archive the worklist with the decision record. Do not maintain it as a second page directory.

## Where readers start

Use **one Git source with two reading surfaces**. The repository handbook serves contributors, product reviewers and operators. A curated help collection serves brewers in the web app and through mobile deep links. Both start in plain Markdown. Each topic has one canonical source per audience. Public help is an explicit selection. Never publish the repository tree wholesale.

| Home | First questions | Canonical material |
| --- | --- | --- |
| **Use MeadTools** | How do I start a brew, fix a reading or recover an import? | Task guides, troubleshooting and worked examples. Approved help only. |
| **Product behavior** | What is supported on each platform? What changes after expiry? | Feature rules, permissions, exceptions, release status and acceptance examples. For maintainers, support and QA. |
| **Engineering** | Where does this calculation run? How do I change it safely? | Setup, architecture, domain boundaries, data flow, API conventions, tests and decisions. |
| **Operations** | How do I release, recover or verify a service? | Maintainer procedures with prerequisites, stop conditions, checks, rollback and escalation. |
| **Reference** | What is the schema, route or equation? | Generated API and ERD, glossary, package map and existing formula pages. Filter by audience. |
| **History** | Why did we decide this? What passed on a given device? | Dated evidence, superseded decisions, closed plans and release records. Opt in to search. |

Functional docs cover **how to do it** and **what should happen**. Split those only when access, platform differences or exceptions justify a product page. A simple calculator may need one guide and an existing formula link. Technical docs own implementation and verification. For a task with multiple pages, connect them using the same feature ID. Public links must never point into restricted material.

### Proposed source layout

```text
README.md                        concise setup and reader choices
docs/README.md                   GitHub-friendly handbook home
docs/help/brews/record-gravity.md
docs/product/brews/offline-entries.md
docs/engineering/mobile/outbox.md
docs/domain/                     existing canonical domain guides
docs/operations/                 new runbooks
docs/decisions/                  accepted decisions with rationale
docs/plans/                      active proposals with an exit condition
docs/evidence/                   dated QA and research records
docs/archive/                    superseded material
docs/database/ + docs/releases/  existing generated and release paths
```

Navigation can point to files outside these folders. Keep app READMEs short and runnable, package notes close to code and agent instructions in place. Give every durable page one primary navigation position and related links. Generate topic lists from metadata. Maintain only the small hand-curated home and section order.

## Reading experience

**Home.** Lead with search and four verbs — Use, Understand, Build, Operate. Below them show common tasks such as “Start a brew from a recipe”, “Recover an offline entry” and “Change an API”. Put reference shortcuts beside those tasks. Show reviewed updates with their affected platform. Avoid a feed of recent commits.

**Article.** Use a warm neutral background, deep green text, restrained honey accents and tabular numbers for readings. Match the existing design tokens after checking contrast. Use 17–18 px body text, 1.6 line spacing and a 65–75 character column. Desktop gets a grouped left rail, central article and short section outline on wide screens. On phones use one column, a contents sheet and an inline page outline. Keep actions available by keyboard with visible focus, skip links and Escape. Support dark mode, reduced motion, 200% zoom and a 360 px viewport.

**Wayfinding.** Show breadcrumbs, platform and availability, a one-sentence outcome and a clear next task. Put problems beside the step where they occur. Use diagrams for flows like device → outbox → API → timeline, with a text equivalent. Use cropped, annotated screenshots only where location matters. Pair each with alt text, a sanitized example and an owner. Never rely on color alone for a warning or status.

**Search.** Index title, aliases, headings and body in that order. Group by task, behavior, engineering and operations. Offer platform and release filters. Map SG to specific gravity, queued to waiting to sync, and bottles to finished meads. A query for “offline gravity” should return the guide first for brewers and the guide plus related rules and tests in the handbook. Show a matching excerpt and section anchor. Build separate indexes so internal text cannot leak through public search, assets or snippets.

**Implementation choice.** Pilot a static Markdown handbook using VitePress in an isolated tooling directory, with GitHub-readable relative links and a thin theme. Validate existing Markdown, search quality, offline build, preview hosting and workspace impact in a spike before adding a dependency. If rendering requires rewriting existing documents or maintaining duplicate sources, use a generated GitHub index and the existing web Markdown stack for the pilot. Keep writing independent of framework-specific components.

For public help, extend the existing web [recipe navigation](../../../../apps/web/components/docs/RecipeBuildingNav.tsx) and [content loader](../../../../apps/web/app/[locale]/[...pathName]/page.tsx) patterns. Build an explicit route manifest from approved help, reject collisions with existing pages and test localized fallback. Keep the handbook outside the catch-all. Start with a local build and PR artifact. Choose access controls before any hosted preview. A hidden navigation item offers no confidentiality in a readable repository.

## One feature, three answers

These samples describe the checkout. Confirm the current UI on devices and release availability before public use.

### Guide · Record gravity while offline

**Mobile · Brew tracking** — You can save a reading on your device and send it when your connection returns.

1. Open an available brew, choose **Add entry**, then **Gravity**.
2. For a routine reading, select **Reading** and check the unit. In SG, enter `1.050` or `1,050`. If you enter `1050`, add the decimal separator.
3. Choose **Save entry** once. Find the reading on the timeline. **Waiting to sync** means the device still has work to send.
4. Reconnect and check the timeline. If **Retry now** appears, use it on that row. If asked, sign in again with the original account.

**Before discarding** — Discard removes the unsent copy from this device. To keep the reading, retry the existing entry instead of entering it again.

### Product · What counts as saved?

| Situation | Expected result |
| --- | --- |
| Valid reading, connection lost | A local timeline row shows delivery status. It cannot be assumed visible on another device. |
| Upload in progress | Retry and discard are unavailable while sending. |
| Server accepted the entry but the reply was lost | Retrying the same item must produce one server entry. A newly entered reading is a separate action. |
| Sign-in expired | The entry needs authentication. Show recovery instructions and retain account isolation. |

### Engineering · Why retries do not duplicate a reading

A queued create retains its client-generated entry ID across attempts. The [entry route](../../../../apps/web/app/api/brews/[brew_id]/entries/route.ts) and [idempotency rules](../../../developer/brew-entry-idempotency.md) define replay behavior. Check [input parsing](../../../../apps/mobile/src/outbox/gravity-entry-form.ts), [delivery presentation tests](../../../../apps/mobile/test/timeline-delivery.test.ts) and [server replay tests](../../../../apps/web/lib/brews/createBrewEntryIdempotently.test.ts) when changing the flow. Keep batch creation, editing and deletion outside this guarantee unless verified separately.

**Acceptance check** — Save once offline, reconnect, simulate a lost acknowledgement in a deterministic test and replay the same request. Verify one persisted row, one visible reading and no cross-account delivery. Record device, build and test outcome in evidence. A dated pass does not establish current release status.

## How a change stays current

**Make the feature PR the unit of revision.** One contributor edits the source beside the change. A reviewer checks it against the same preview or test. The monthly release promotes verified help and checks for gaps. It should never require reconstructing the product from a month of commits.

### A five-minute edit

1. Click **Edit this page** to open the canonical file against `preview`, or open its source locally. Show source path, last substantive review, responsible area and a **Report a problem** link prefilled with the page ID and version.
2. Edit the affected step or rule. For a new topic, a proposed `npm run docs:new -- brews/record-gravity` scaffolds only the chosen page type and suggests the nearest owner. Supply a title and example. Keep metadata short.
3. Run proposed `npm run docs:dev` for live preview or use the PR artifact. Run proposed `npm run docs:check` for links, metadata, public boundaries and affected pages. A copy change should require no database, app boot or external service.
4. Open a PR to `preview`. Review the rendered change on a phone width and desktop. The author records the tested behavior or identifies which existing test proves it. A reviewer confirms scope and marks the page reviewed.
5. Merge once. Generate navigation, search and review reports from source. Build published help from the released revision and approved availability only. Preserve stable URLs when titles change.

Proposed metadata for a new guide, with the title taken from its H1 and ownership inherited from the area map:

```yaml
---
id: brews.record-gravity
kind: guide
feature: brews.offline-entries
platforms: [mobile]
status: draft
---
```

Use `draft → reviewed → published → retired` for help. Handbook pages can stop at reviewed. Publication also requires an allowlisted ID, a matching released platform and locale review. Keep review evidence in the PR and record the reviewed revision in a generated report. A formatting commit must never reset review age. Legacy pages can use a sidecar map until touched, especially files parsed by scripts.

| Template | Required content |
| --- | --- |
| Guide | Outcome, prerequisites, numbered actions, success signal, recovery, next task |
| Product rule | Actors, access, platform differences, examples, exceptions, acceptance test |
| Engineering | Responsibility, data flow, invariants, failure modes, source and tests |
| Runbook | Trigger, permissions, preflight, steps, stop conditions, validation, rollback |
| Decision or evidence | Date, scope, conclusion, unresolved items, superseding link or follow-up |

### Review without busywork

Add a short PR prompt. **What behavior or contract changed? Which page did you check? What proves it?** Accept a link to updated docs, a reviewed existing page with a reason it remains accurate, or a specific no-impact explanation. A formatting-only change needs no prose edit. A user-visible change with no guide needs a guide or a named follow-up with an owner and release decision.

Maintain one small area map. Match paths to a feature, responsible role and canonical pages. A change to `apps/mobile/src/outbox/**` suggests the offline guide, product rules and delivery tests. A change to `packages/core/**` suggests affected calculator explanations on both platforms. Broad paths like the shared locale file need key-level filtering. Compare both sides of renames. Start with suggestions, collect false positives, and avoid forcing every consumer to change.

| When | Automation | Human responsibility |
| --- | --- | --- |
| On edit | One command checks touched docs, internal anchors, image alt text, unique IDs and redirects. | Author checks labels, examples and recovery. |
| PR to preview | Render changed pages, show affected topics, validate navigation and public output. Fail new broken links, leaked private entries, route collisions and missing required fields. Baseline inherited debt. | Area reviewer verifies behavior. Maintainer approves operator procedures and public scope. One person may cover both roles. |
| Weekly | Report external link failures after retries, unreachable pages, changed sources since review and unowned areas. Group by owner. | Triage genuine issues. Ignore transient outages and close stale plans. |
| Monthly release | Compare released changes against the area map and approved pages. Smoke-test high-use tasks and redirects. | Release lead checks availability separately for web, mobile and helper, then records exceptions in the existing release record. |
| Quarterly | List high-risk pages without substantive review in 90 days and other active guides after 180 days. | Recheck access, deletion, billing, recovery and release steps first. Archive superseded guidance. |

The cadence and thresholds are starting proposals. Keep docs impact advisory for two release cycles. Measure missed changes and irrelevant warnings before making a missing disposition blocking. Keep structural checks independent of discretionary app-check skips. Do not require external link availability, paid model calls or destructive setup for documentation CI.

**Localization.** Keep UI strings and dated release entries in their existing Git and Weblate flow. Write English help first. Decide separately whether Markdown translation belongs in Weblate after testing links, placeholders, screenshots and fallback. Track the English revision each translated page covers. Flag outdated translations, show an explicit English fallback where appropriate, and keep human German corrections in German-only PRs. Do not imply that translated UI means translated help.

## Migration by area

| Order and area | Functional work | Engineering and operations work |
| --- | --- | --- |
| 1 · Brews and Mobile | Offline gravity, timeline, stage changes, recipe snapshots, QR linking, photos and recovery. Mark mobile availability. | Outbox, retries, batch limits, attachment lifecycle, platform QA and tablet layouts. Use brew-domain and mobile verification records. |
| 2 · Recipes and calculations | Start, save, share, scale, calculate, troubleshoot units and follow the tutorial. Link the eight existing math pages. | Map core, recipe-builder, recipe-workflows and schemas. Cross-check examples against fixtures and tutorial steps. |
| 3 · Inventory and equipment | Import and correct a sheet, receive stock, use bottles, transfer equipment and interpret unknown costs. | Extract the four current plans across inventory and photos. Check import limits in code, transaction behavior and inventory-domain tests. |
| 4 · Account and devices | Sign in, manage devices, link a hydrometer, interpret missing readings, understand Premium, credits and account deletion. | Separate auth, sensor ingestion, premium-domain and credit-accounting from admin controls. Verify entitlement changes with the maintainer. |
| 5 · Chat and integrations | Chat limits, consent, public and account reads, draft handoff, client setup and recovery. | Map chat-domain, recipe-agent and wiki-knowledge. Distinguish runtime readiness, OAuth and actual tool discovery. Promote regression cases before archiving evaluations. |
| 6 · BJCP and sharing | Choose 2026 or legacy 2015, prepare entry text, use public recipes, brews and taplists. | Link bjcp-domain, helper fallback, service contracts, deployment and rollout decisions. Verify links to externally maintained downloads. |
| 7 · Contributor platform | A runnable first change for web, mobile and helper. | Map api-client, api-contract, i18n and design-tokens. Cover Prisma, testing, CI, app impact, Weblate, release, recovery and support. |

Run the contributor quick start in the first milestone. The last wave completes the deeper platform material. Keep the brewing wiki as the subject reference. Its [reviewed catalog](../../../../packages/wiki-knowledge/README.md) supports discovery and has its own refresh process. Link to it for brewing background. Avoid copying its articles or feeding internal docs into assistant search.

### Paths that require special care

- **Releases.** [Release policy](../../../../scripts/release-policy.mjs), the [monthly window](../../../../scripts/monthly-release-window.mjs), [PR checks](../../../../scripts/check-pr-release-notes.mjs) and the release skill rely on exact files, sections or dated pairs. Keep those paths. Do not insert front matter into parsed records. Preserve the separate publication process.
- **Integration bundles.** [Submission packaging](../../../../apps/web/scripts/package-mcp-submissions.mjs) reads the marketplace materials and recording run sheet by path. Keep the install files, plugin instructions and marketplace assets with their consumers. Test packaging after any change.
- **Generated references.** Link `/api`, [OpenAPI](../../../../apps/web/public/openapi.json), the [database viewer](../../../database/erd.html) and dictionary. Preserve public exclusions. API changes still require `contracts:generate`, `openapi:generate` and `test:api-contract`. Schema or migration changes still require `db:erd` and `db:erd:check`. Never edit generated artifacts to improve prose.
- **Web content.** Check the catch-all, locale fallback, recipe pager, tutorial, static HTML, PDF assets and legal links. Test the migration proposal and onion-mead filenames as possible URLs before deciding their fate. Confirm exposure and ownership. Preserve working links with explicit redirects or a reviewed removal. Keep legal changes in their own review.
- **Build impact.** [App impact](../../../../scripts/app-impact.mjs) treats shared scripts and packages broadly. [Quality impact](../../../../scripts/quality-impact.mjs) also considers manifests and lockfiles. Test prose-only edits, docs-tool changes and public-help changes separately. Ensure released help actually rebuilds web even when only `docs/help/` changes. Avoid triggering unrelated app builds for handbook prose.
- **Visibility.** Keep local notes, ignored files, credentials, exports and private support data outside discovery. Build from tracked, explicitly selected inputs. Test the public artifact, search index and sitemap with a forbidden fixture. Do not expand access to operator or review material.

## Delivery sequence

Effort ranges are planning estimates for one contributor with timely reviews. They exclude translation, hosting approvals and new product work. Re-estimate after the pilot using observed writing and testing time.

| Slice | Effort | Deliverable and exit test |
| --- | --- | --- |
| 1 · Repair entry points | 1–2 days | Correct root and mobile READMEs. Add docs home, three app starts, workspace table and links to active procedures. A newcomer can find setup and the release checklist in two selections. |
| 2 · Prove one topic | 2–4 days | Build the local reader, templates and offline sample. Test one edit from source through preview. Verify keyboard, phone, dark theme, search, direct URLs and public isolation. Choose the renderer here. |
| 3 · Prevent regression | 2–3 days | Add PR prompt, area mapping, structural checks, redirect tests and review report. Demonstrate a broken anchor fails, a changed outbox suggests the guide, and a typo needs no app boot. |
| 4 · Migrate by feature | 2–5 days per wave | Use the seven areas above. Each PR delivers a complete task, source links, owner and tested recovery path. Split large waves. Update inventory dispositions and preserve history. |
| 5 · Cut over and prune | 2–3 days | Verify redirects, generated outputs, release and packaging consumers. Review remaining candidates individually. Replace old indexes, archive the worklist and measure the first release. |

**Move protocol.** Search for the path, filename, slug, anchor and bare references in code, tests, workflows, skills and instructions. Check external use before a URL change. Extract live content first. Move in a small PR, update consumers atomically and test old links. Prefer permanent aliases for published URLs. For GitHub-only moves retain a short pointer where inbound links matter. Remove duplicates only after verifying a replacement and preserving history. Never treat an old date as deletion approval.

**Rollback.** Keep the current routes serving until the new build passes. Revert a failed migration PR as a unit, restore the previous manifest and search index, then recheck old URLs. Keep release automation paths unchanged throughout the first pass.

### How to tell whether it worked

Before the pilot, time a first-time reader finding five answers — recover an offline reading, import stock, locate the retry guarantee, change an API, prepare a release. Repeat with the same prompts and new readers where possible. Record time, wrong turns and whether the answer matched the build.

- Aim for four of five answers within 60 seconds, with no history page mistaken for live instructions.
- Require every active page to have an owner, a navigation path and a valid source. Require zero broken internal links and zero restricted items in public output.
- Aim for a small revision previewed in five minutes. Measure from opening the page through seeing the rendered edit.
- After two releases, sample ten behavior-changing PRs or all if fewer. Report missing updates, false alarms and overdue reviews. Adjust the map and cadence before adding gates.

The first decision is whether the offline example helps both readers find the right answer. Defer a public domain, a separate CMS and bulk file relocation until that is demonstrated.
