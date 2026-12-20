# Testing

Each workspace has its own test command. Run the ones for what you changed, then `npm run typecheck`. `npm test` at the root runs most package suites but not everything, for example not the mobile tests or the BJCP helper.

| You changed | Run | Then check by hand |
| --- | --- | --- |
| Calculations or the recipe builder | `npm run test:core`, `npm run test:recipe-builder`, `npm run test:recipe-workflows` | A known recipe in US and metric units, unit switching, displayed rounding |
| Brew tracker or inventory | `npm run test:brew-domain`, `npm run test:inventory-domain`, `npm test --workspace @meadtools/web` | A retried entry shows up once, and stock balances are right |
| An API route | `npm run contracts:generate`, `npm run openapi:generate`, `npm run test:api-contract`, `npm run test:api-client` | The route rejects other users’ records, and appears in or is left out of the public reference as intended |
| Mobile | `npm run mobile:typecheck`, `npm test --workspace @meadtools/mobile` | Phone and tablet layouts, offline save and sync, switching accounts |
| BJCP | `npm run test:bjcp-domain`, plus the helper’s `test`, `typecheck`, `lint` and `build` | Both editions, the fallback catalog, editing entry text and then changing an input |
| Chat or MCP | `npm run test:chat-domain`, `npm run test:recipe-agent`, `npm run test:wiki-knowledge`, `npm test --workspace @meadtools/web` | Consent and error cases, with mocks |
| Docs or release workflows | `npm run docs:check`, `npm run test:workflows` | The changed pages, search, keyboard navigation, phone width |

## Testing in the app

1. Use the seeded local data and `npm run dev`.
2. Go through loading, empty, invalid and success states. On web, check keyboard focus, dialogs and a phone-width window. On mobile, check both iOS and Android where behavior differs.
3. Refresh or restart and check again. A success message doesn’t prove something was saved.
4. Where it applies, check what another account and a signed-out visitor see.

Tests that reset or delete data need a separate throwaway database, not your development one.

Tests that call a real AI provider cost money. Use the fixtures, and get approval before a paid run.

## Where tests live

Web lists its test folders in `apps/web/package.json`. Packages use `test/` with Node’s test runner. Mobile uses `apps/mobile/test/`, and the BJCP helper uses Vitest. [Which CI jobs run](app-impact.md) explains which of these run on a PR.
