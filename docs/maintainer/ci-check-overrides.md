# Skip a PR check

If a PR is blocked by a failure that has nothing to do with it, such as a flaky export or an outage, a label can skip that check for the PR. The skip label applies only to the PR. On `preview` and `main` after merge, the normal app-impact rules determine which checks run.

| Label | Skips |
| --- | --- |
| `skip-web-check` | Website lint, typecheck, tests, OpenAPI and PostgreSQL verification, and the Vercel PR preview |
| `skip-mobile-check` | Mobile typecheck and export |

Neither label skips **Verify MeadTools Docs**. Neither is allowed on an armed release PR. The gate refuses to open if one is there.

Adding or removing a label that Quality uses reruns it for the current commit, cancelling any run in progress. Other labels don’t affect it. The list is in `.github/workflows/quality-labels.yml`. Labels on a PR from a fork need a manual rerun.

Remove the label once it’s not needed. Say in the PR why you added it.

## Vercel

Vercel reads `skip-web-check` through its system environment variables, so **Automatically expose System Environment Variables** must be on in the Vercel project. If Vercel can’t reach GitHub to read the labels, it builds the preview anyway.
