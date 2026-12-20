# Release notes

Release notes go through two stages. During preparation they’re an internal draft that nobody outside sees. After production is verified, they become a dated public entry on [/release-notes](https://meadtools.com/release-notes). Publishing that entry also sends the [product-update email](monthly-release-emails.md), so it must never be used as a placeholder.

## 1. The internal draft

Before the monthly promotion, write `docs/releases/YYYY-MM.json`:

```json
{
  "title": "January 2027",
  "summary": "A short overview of what changed for users.",
  "products": {
    "web": { "items": ["A change people can use on the website."] },
    "api": { "items": ["A change to a public API operation."] }
  }
}
```

- Include only products that shipped something: `web`, `mobile`, `chat`, `api`. Each needs at least one item.
- `mobilePreview` is for mobile progress that reached `main` without a store release. It’s labeled as a preview, doesn’t count as a shipped product and doesn’t send mobile email. A draft with only `mobilePreview` isn’t a release.
- Describe things as users will see them. Be explicit about anything in beta or not yet on mobile.

Merge the draft to `preview` through a normal PR, and reference it in the promotion PR as `Release-note draft: docs/releases/YYYY-MM.json`. The release-note check only accepts a changed, valid draft on a reviewed `preview` → `main` promotion. Feature and hotfix PRs can’t use it.

If nothing shipped this month, record that in the monthly record and write no draft, entry, GitHub Release or email.

## 2. The public entry

After the release is deployed and verified:

1. Add an entry under `releaseNotes.entries` in `packages/i18n/locales/en/default.json`. The key is the actual production release date:

   ```json
   "2027-01-04": {
     "title": "January 2027",
     "summary": "…",
     "products": { "web": { "items": ["…"] } }
   }
   ```

   Copy only items you verified in production.
2. Run `npm run release-notes:check`.
3. Merge to `preview`. Weblate adds the German entry in a separate commit for review. Don’t edit the German file by hand. The site falls back to English until the translation is in.
4. Promote it with a [publication PR](monthly-release-gate.md#post-deployment-publication) once Larry approves publication.

Each entry gets a permanent page at `/release-notes/YYYY-MM-DD`. The older 4.0 and 3.5 notes are English-only MDX pages linked from the archive.

## GitHub Release text

Once the entry exists, run `npm run release:drafts -- YYYY-MM-DD`. It writes `release-drafts/YYYY-MM-DD/github-release.md` (ignored by Git) and suggests the tag `release-YYYY-MM-DD`. It doesn’t create the tag or the release. Check the text against the deployed SHA before using it. A month with no shipped product fails here on purpose.
