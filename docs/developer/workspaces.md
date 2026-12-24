# Repository layout

MeadTools is an npm workspaces monorepo with three apps and sixteen shared packages. The web app is also the API server and the only code that touches the database. Mobile and the BJCP helper are clients.

## Apps

| App | Stack | Where to start |
| --- | --- | --- |
| `apps/web` | Next.js App Router, Prisma, PostgreSQL | Pages in `app/[locale]/`, API routes in `app/api/`, server logic in `lib/`, UI in `components/` |
| `apps/mobile` | Expo and Expo Router | Screens in `src/app/`, offline entry queue in `src/outbox/`, API wiring in `src/api/` |
| `apps/bjcp-helper` | React and Vite, deployed separately | `src/App.tsx`. Classification rules live in `packages/bjcp-domain`. |

## Shared packages

Packages are plain TypeScript with no React, Next.js or Prisma imports, so web, mobile and the server can all use them. `npm run check:package-boundaries` enforces this.

| Package | Owns |
| --- | --- |
| `core` | Brewing math: gravity, ABV, nutrients, stabilizers, blending, transfer loss, the standalone calculators |
| `recipe-builder` | Recipe builder state and transforms: default units, scaling, primary targets, unit changes |
| `recipe-workflows` | Multi-step recipe tasks shared by chat and MCP, such as building a draft from a description, and the headline numbers shown for a recipe |
| `schemas` | Zod schemas for stored recipe and nutrient JSON, and the types every other package uses for them |
| `brew-domain` | Brew stages and which entries belong to them, reading entry data, which OG and latest gravity count, gravity readings and refractometer correction, ABV estimates, timeline, entry payloads, recipe snapshots, hydrometer chart data, QR destinations, hydrometer setup text |
| `inventory-domain` | Stock quantities, unit conversion, matching, deductions, finished mead, equipment, spreadsheet import |
| `bjcp-domain` | The 2026 BJCP style rules, styles and Polish varieties |
| `chat-domain` | Chat message types and the streaming event format |
| `recipe-agent` | Tool definitions and policy for hosted chat and the MCP server |
| `wiki-knowledge` | The bundled wiki search catalog and page fetching |
| `credit-accounting` | Chat credit arithmetic |
| `premium-domain` | Membership and capability rules |
| `api-contract` | Zod request and response schemas for API routes, and the generated types |
| `api-client` | Typed HTTP client used by mobile |
| `design-tokens` | Colors, spacing and type shared by web and mobile |
| `i18n` | English strings and translations |

## What belongs in a package

Core logic goes in a package, even if only one app uses it today: calculations, unit conversions, defaults, limits, stage and entry rules, and reading or building stored JSON. Two apps with their own copy eventually disagree. Mobile once used a brew’s earliest original gravity reading while the website used the latest, so the same refractometer reading could be saved as two different gravities.

Apps keep what’s specific to them: layout, text, navigation, parsing what someone typed, database queries and device features. For example, `readGravity` in `brew-domain` converts and corrects a gravity reading. Each app’s form turns its own text field into a number first and chooses its own error message.

## Where a change usually goes

- **A number is wrong.** Reproduce it in `packages/core` with a unit test first. Web, mobile, chat and MCP all call the same functions. See [Calculation rules](calculation-boundaries.md).
- **A new field on a brew.** Prisma model → query in `apps/web/lib/db/` → projection in `brew-domain` → schema in `api-contract` → client method → UI. [Add or change an API route](api-contract.md) walks through the API part.
- **A new screen.** Web pages go under `apps/web/app/[locale]/`, mobile screens under `apps/mobile/src/app/(app)/`. Put any logic both apps need in a package rather than copying it.
- **New UI text.** Add English strings to `packages/i18n/locales/en/default.json`. Translations come through Weblate. See [Translations](../maintainer/translation-workflow.md).

## Markdown pages on the website

`apps/web/app/[locale]/[...pathName]/page.tsx` serves Markdown and MDX from `apps/web/content/`. The recipe-building chapters live there and are also published in these docs, so edit them in one place.

Calculator links come from `apps/web/lib/navigation.ts`. Some older paths only redirect. For example, the ABV calculator is served from `/extra-calcs`.
