# Review the docs for a release

Before each monthly promotion, someone checks that the docs match what’s actually shipping. The gate won’t open without a `Docs verified` line for the exact base and head. A Markdown file being changed doesn’t mean it’s correct, and a page not being changed doesn’t mean it’s still correct.

## On the Friday before

1. Check out the release candidate (the current `preview`). Find the base, the SHA of `main` as deployed, and the head.
2. Run:

   ```sh
   npm run docs:check
   npm run docs:review -- <base-sha> <head-sha>
   ```

   Use full SHAs. The review compares the two committed trees, not your working copy.
3. Open `docs/handbook/review.html` and go to **Maintainer Docs → Release review**. Changes are grouped by feature area, each with the pages that cover it. **Other changes** lists files that don’t map to any area, such as new routes, new config or new screens. Each of those needs a decision too.
4. For each area, compare the shipped behavior with the pages. Check the steps, labels, who has access, platform availability, API changes and anything an operator needs to do. Mark it **Current**, **No impact** with a reason, or **Needs an edit**.
5. Fix anything marked **Needs an edit** in a PR to `preview`. If a feature is being held back, the docs should say it isn’t available yet. Don’t leave instructions for it.
6. Export the report as Markdown before reloading the page, since decisions live in browser storage. Link it from the monthly record.

## On the promotion PR

If anything merged after Friday, or `main` moved, run the review again for the new base and head. When it’s done, add this line to the PR body with full lowercase SHAs, base first:

```text
Docs verified: <base-sha>..<head-sha>
```

Attach the report to the PR as well. Don’t commit it, since that would change the head you just verified. A new head or base means the line is stale and the gate stays closed.

Without a local checkout, the **Verify MeadTools Docs** CI job’s impact summary lists the same groups.

## After deploy

Open the published docs and check the three section links, search, one changed guide, the API reference and the ERD. Make sure the deployed site actually updated before saying it did. If the docs deploy is broken, roll back to the last verified build.

[Monthly release gate](monthly-release-gate.md) covers the rest of the release.
