# Translations

English strings live in `packages/i18n/locales/en/` and are written by whoever builds the feature. German is produced by [Weblate](https://translations.meadtools.com), machine-translated first and then reviewed by a person. Git is the source of truth. Weblate reads from and commits to `preview`.

A feature with new English text doesn’t wait for German. It merges, Weblate adds a German suggestion, and that suggestion ships marked for review.

## What happens after a feature merges

1. A PR adds or changes English strings and merges to `preview`.
2. The preview deploy and EAS preview build **wait**, so a build never ships without the German files. Exception: if the PR also adds a database migration, web builds right away, since the migration has already run on the shared preview database.
3. GitHub’s push webhook tells Weblate to update. Its Automatic Translation add-on (OpenAI, using the project glossary and informal German) writes German suggestions in the **Needs editing** state. They’re never auto-approved.
4. Weblate commits German-only changes and pushes them to `preview`, every 15 minutes at most.
5. That Weblate commit releases the held build.
6. A GitHub workflow creates or updates the German review issue, pointing to the exact Weblate commit and, where it can, the source PR.

If Weblate can’t push, the preview deploy stays held. Check the component and add-on activity in Weblate before retrying or working around it.

| English change | What Weblate does |
| --- | --- |
| New string | Adds a German suggestion in Needs editing |
| Changed meaning | Marks the German for review and suggests a new translation |
| Deleted string | Removes the German key |

## Reviewing German

The review issue links to a saved Weblate filter of everything not yet approved. The German reviewer (`rizzek`) or `ljreaux` handles it in one of three ways:

- **Fix in Git (preferred).** Branch from `preview`, edit only `packages/i18n/locales/de/`, and open a German-only PR. When it merges, a workflow checks that the values still match Weblate and marks just those strings approved. PRs from `rizzek` are trusted automatically. For another reviewer, a maintainer adds the `translations-approved` label.
- **Approve as-is.** Comment `/approve-weblate <commit>` on the review issue, for example `/approve-weblate bd1cdb2`. The workflow checks that it’s a German-only Weblate batch listed on that issue and that the values haven’t changed, approves them and replies with the result. No commit or deploy happens.
- **Fix in Weblate.** Fine for small fixes. Weblate commits the change to `preview`.

The GitHub issue is a to-do list, not a second copy of the translations.

Never bulk-rewrite approved German. To change terminology, update the Weblate glossary and style instructions and retranslate only strings that aren’t approved yet.

## Hotfixes

A hotfix branch is based on `main`, but Weblate only follows `preview`. So:

1. Bring the fix’s English and code into `preview` with its own PR, so Weblate translates it normally.
2. After Weblate pushes the German, copy only the German keys the hotfix changed into the hotfix branch, and note the Weblate commit you copied from.

Don’t merge `preview` into `main`, copy the whole German file or point Weblate at `main`. Later corrections to those strings go to `preview` as usual and reach `main` through another isolated PR.

## Configuration

Weblate has two components, `default` and `yeast-table`, both on `preview`, with a write-enabled deploy key and **Push on commit** on. The commit schedule is in `ops/weblate/settings-production.py`. The OpenAI key lives only in Weblate’s server config, not in GitHub. Hosting, backups and account setup are in the [Weblate operations guide](../../ops/weblate/README.md). Accounts are created by the owner, since public sign-up is closed.

## If machine translation goes wrong

Turn off the Automatic Translation add-on or the component’s push setting. Fix the glossary or style instructions, then retranslate only the affected strings that aren’t approved yet. Don’t reset approved strings. Encrypted daily off-site backups exist for recovering the Weblate host.
