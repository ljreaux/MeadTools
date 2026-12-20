# Follow-up plan for test organization

The goal is to find the test for a behavior from its owning workspace and to run it reliably from CI. This proposal leaves the existing suites and runners in place until their discovery rules have been checked.

## Current discovery

| Owner | Current location | Command or discovery constraint |
| --- | --- | --- |
| Shared packages | `packages/<name>/test/` | Check the package script. The root suite calls named workspace scripts. |
| Mobile | `apps/mobile/test/` | `npm test --workspace @meadtools/mobile` runs a single-level TypeScript glob. |
| BJCP helper | `apps/bjcp-helper/tests/` | Vitest runs from the helper workspace. |
| Web | `apps/web/lib/` and selected subdirectories, plus a packaging script test | The [web manifest](../../../apps/web/package.json) lists specific globs. Adding a subdirectory can silently omit tests. |
| Root automation | `scripts/` | `test:workflows` enumerates files. ERD has its own suite. The web command also runs the root OpenAPI scanner test. |
| Docs | `docs/handbook/` | `npm run docs:check` builds the site before testing the generated artifacts. |

## Proposed sequence

1. Capture the discovered file list and test names for each command on a clean checkout. Compare against tracked test files. Include the independent Mobile, BJCP, Docs and ERD jobs.
2. Keep shared logic tests with their package and platform tests with their app. Pilot `apps/web/test/<feature>/` with one small suite. Update discovery in the same change. Keep fixture paths explicit and make sure each test runs once.
3. Group workflow and generator checks by their owning script. Decide which command owns the OpenAPI scanner before removing its web invocation. Preserve the web job’s coverage.
4. Keep guarded database checks, device evidence and paid provider evaluations separate from ordinary unit tests. Preserve their existing prerequisites and approvals.
5. Compare discovered names and results before and after each move. Verify CI path filters, workspace commands and references in guides. Roll back a move if a test disappears or a new runner starts external work.

A good first change is a discovery report that identifies omitted or duplicated tests without moving files. Agree on directory conventions after inspecting that report.
