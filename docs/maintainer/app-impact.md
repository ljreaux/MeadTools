# Which CI jobs run

The quality workflow runs Web, Mobile and BJCP helper checks when the changed paths affect those apps. Mobile checks include typecheck, config tests, Expo compatibility and an Android export. The docs check always runs, even for documentation-only changes.

The **Determine affected apps** job in `.github/workflows/quality.yml` runs `node scripts/app-impact.mjs --quality --github-output` and sets separate `web`, `mobile` and `bjcp-helper` outputs that determine which app jobs run.

## What counts as a mobile change

Mobile checks run when a PR changes:

- anything in `apps/mobile/`
- a workspace package that mobile depends on, directly or indirectly, through dependencies, dev, optional or peer dependencies. Both the old and new `package.json` are read, so removing a dependency still triggers the check. `i18n` is included even though mobile doesn’t list it.
- a lockfile entry reachable from mobile or one of those packages
- root `package.json`, shared TypeScript config, npm or Node config, anything in `scripts/`, or GitHub workflow files. These are treated conservatively because they can affect any build.
- a package path the script doesn’t recognize

They don’t run for documentation-only changes, locale-only changes, or packages mobile doesn’t use, such as `recipe-agent`. Shared packages that mobile imports, including `recipe-workflows`, do trigger mobile checks. If the script can’t read a manifest or lockfile, it runs the checks to be safe.

## Docs

**Verify MeadTools Docs** runs on every PR and on pushes to `main` and `preview`, whatever the app impact. It runs `docs:check` and uploads the built reader and ERD as an artifact.

## Deploy builds are separate

The same script also decides deploy builds for Vercel and EAS preview (`scripts/eas-preview-build-gate.mjs`). Those follow different rules. In particular, a `preview` push that changes English strings waits for Weblate’s German commit before building. See [Translations](translation-workflow.md). Quality CI doesn’t wait. It checks source changes right away.

One exception on `main`: a push that adds a dated release entry builds the web app, because a publication PR has no Weblate follow-up there.

## Changing the rules

Edit `scripts/app-impact.mjs` and add cases to `scripts/app-impact.test.mjs` and `scripts/quality-impact.test.mjs`, including real mobile dependency paths and lockfile changes. Run `npm run test:workflows`.

If a PR has an unrelated failure, see [Skip a PR check](ci-check-overrides.md).
