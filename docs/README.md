# MeadTools Docs

[Build the reader](handbook/README.md) · [Update a page](maintainer/documentation.md) · [Review a release](maintainer/release-review.md)

Generated from the [catalog](handbook/catalog.mjs). Run `npm run docs:index` after changing navigation or titles.

## User Guides

### Getting started

- [Get started with MeadTools](guides/start.md)
- [Your first traditional mead](guides/first-mead.md)
- [Use MeadTools on your phone or tablet](guides/mobile.md)
- [Sign in and manage your account](guides/account.md)

### Batch walkthroughs

- [Make a fruit mead and backsweeten it](guides/fruit-mead.md)
- [Brew a recipe again](guides/rebrew.md)
- [Follow a batch with a wireless hydrometer](guides/hydrometers.md)
- [Log readings with no signal](guides/offline.md)
- [Bottle, label and share a batch](guides/packaging.md)
- [Prepare a competition entry](guides/bjcp.md)

### Reference

- [How the brew tracker works](guides/brews.md)
- [Resize, retarget or print a recipe](guides/scaling.md)
- [Which calculator do I need?](guides/calculators.md)
- [Share a recipe or brew](guides/sharing.md)
- [Work with the recipe assistant](guides/assistant.md)

### Inventory

- [Track stock, bottles and equipment](guides/inventory.md)
- [Find the cost of a batch](guides/costs.md)
- [Import and export stock](guides/transfers.md)
- [Inventory collection workbooks](developer/inventory-transfers.md)

### Recipe builder

- [Calculating Gravity](../apps/web/content/recipe-building/calculating-gravity/index.mdx)
- [Calculating ABV and Delle Units](../apps/web/content/recipe-building/calculating-abv/index.mdx)
- [Secondary Ingredients and Dilution](../apps/web/content/recipe-building/secondary-ingredients/index.mdx)
- [Calculating Target YAN](../apps/web/content/recipe-building/calculating-target-yan/index.mdx)
- [Nutrient Schedules and Nutrient Amounts](../apps/web/content/recipe-building/nutrient-schedules-and-amounts/index.mdx)
- [Yeast Amount and Go-Ferm](../apps/web/content/recipe-building/yeast-amount-and-go-ferm/index.mdx)
- [Calculating Stabilizers](../apps/web/content/recipe-building/calculating-stabilizers/index.mdx)
- [Additives and Unit Conversions](../apps/web/content/recipe-building/additives-and-unit-conversions/index.mdx)

## Developer Docs

### Development

- [Run MeadTools locally](developer/setup.md)
- [Repository layout](developer/workspaces.md)
- [BJCP helper](developer/bjcp.md)
- [Integrate with MeadTools](developer/integrations.md)
- [AI agent tooling](developer/agent-tooling.md)
- [Mobile crash reports](developer/mobile-crash-reports.md)
- [Mobile app links](developer/mobile-app-links.md)

### API and data

- [Add or change an API route](developer/api-contract.md)
- [API client](developer/api-client.md)
- [Authentication](developer/sessions.md)
- [Recipe data schemas](developer/shared-schemas.md)
- [Database](developer/database.md)
- [API reference](../apps/web/public/openapi.json)

### Chat and Premium

- [Chat and MCP](developer/assistant.md)
- [Hosted chat](developer/hosted-chat.md)
- [Premium and billing](developer/premium.md)
- [MCP recipe draft handoff](developer/mcp-recipe-draft-handoff.md)

### Domain rules

- [Calculation rules](developer/calculation-boundaries.md)
- [Transfer loss estimate](developer/recipe-loss-estimate.md)
- [Brew domain package](developer/brew-domain.md)
- [Recipe snapshots](developer/brew-recipe-snapshots.md)
- [Brew entry retries](developer/brew-entry-idempotency.md)
- [Mobile brew reminders](developer/mobile-reminders.md)
- [Hydrometer readings](developer/devices.md)
- [Brew QR codes](developer/brew-qr-codes.md)
- [Inventory and equipment](developer/inventory-equipment.md)

### Design and content

- [Design tokens](developer/design-system.md)
- [Design themes](developer/design-themes.md)
- [Wiki search catalog](../packages/wiki-knowledge/README.md)

## Maintainer Docs

### Documentation

- [Update MeadTools Docs](maintainer/documentation.md)
- [Review the docs for a release](maintainer/release-review.md)
- [Past records](maintainer/records.md)

### Releases

- [Monthly release gate](maintainer/monthly-release-gate.md)
- [Release notes](maintainer/monthly-release-notes.md)
- [Product-update email](maintainer/monthly-release-emails.md)
- [Scheduled release jobs](maintainer/release-jobs.md)

### Quality and operations

- [Testing](maintainer/testing.md)
- [Which CI jobs run](maintainer/app-impact.md)
- [Skip a PR check](maintainer/ci-check-overrides.md)
- [Translations](maintainer/translation-workflow.md)
- [Running the services](maintainer/operations.md)

### Support

- [Account and billing support](maintainer/support.md)
- [Admin console](maintainer/admin.md)
- [Delete a user’s data](maintainer/data-deletion.md)

## Repository collections

[Past records](maintainer/records.md) · [Plans in progress](plans/) · [Release records](releases/) · [Database dictionary](database/README.md)
