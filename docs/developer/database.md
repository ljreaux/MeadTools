# Database

MeadTools uses PostgreSQL through Prisma. The schema is `apps/web/prisma/schema.prisma`, and only the web app’s server code talks to the database. Mobile and other clients go through the API.

## Explore the schema

[Open the interactive database ERD](../database/erd.html) to search tables and follow relationships. It works offline. Try searching for `brew_entries`. The [schema dictionary](../database/README.md) describes each table, and there are diagrams by area: [overview](../database/overview.svg), [brewing](../database/brewing.svg), [inventory](../database/inventory.svg) and [billing](../database/billing.svg).

A few things that aren’t obvious from the models:

- Recipe contents are a JSON column (`dataV2`), validated by [the recipe schemas](shared-schemas.md), not separate tables.
- `brews` holds both tracked brews and brews started from a hydrometer. Hydrometer readings are in `logs`, linked to `devices` and optionally to a brew.
- Some constraints, row-level security policies and backfills exist only in SQL migrations, not in `schema.prisma`.
- Some ID columns keep a value after the row they pointed to is deleted. Check the dictionary before assuming a join always matches.

## Change the schema

1. Edit `schema.prisma`.
2. Apply it locally with `npm run db:push --workspace @meadtools/web`. This is fine for a local database, but it doesn’t create migration history or run SQL-only parts.
3. Create a migration for deployment with `npx prisma migrate dev --create-only` from `apps/web`, against a throwaway database. Review the SQL and add any constraints or data backfills by hand. Migrations live in `apps/web/prisma/migrations/`. Don’t edit a migration that has already been merged.
4. Regenerate the ERD and dictionary with `npm run db:erd` and commit the output. CI runs `npm run db:erd:check`, so this is needed for every migration, including data-only ones.
5. If the change affects an API response, update the contract. See [Add or change an API route](api-contract.md).

Deploys run `prisma migrate deploy` before the build. Write migrations so the previous app version can still run against the new schema while the deploy finishes.

## Seed data

`npm run db:reset` deletes the local database volume, recreates it and runs `apps/web/prisma/seed.ts`. The seed reads its user credentials from `.env.local` and loads the catalogs from `apps/web/prisma/seed-data/`. It only runs with `ALLOW_DB_RESET=true`, which the reset and setup scripts set.

If you’ve registered a local ChatGPT developer app for MCP testing, run `npm run db:pin-chatgpt-client --workspace @meadtools/web -- <client-id>` before resetting so the registration survives. You’ll need to reconnect afterward.

## Who can read the database

Only the web server touches the database, through Prisma. The hosted databases run on Supabase, but MeadTools doesn’t use Supabase Auth or its Data API:

- Keep the Supabase **Data API** disabled and automatic table exposure off in both hosted projects.
- Row-level security is on for every public table with **no policies**, and the API roles have no grants. Anything that reaches the database outside the server is denied. The server’s connection role owns the tables, so RLS doesn’t limit it. That means **the app’s own ownership checks are the only thing keeping users’ data apart**, so every query for user data must filter by the signed-in user.
- New tables need the same treatment. Enable RLS and revoke API-role access in the migration, following `20261101010000_harden_server_only_database`. Supabase’s advisor reports “RLS enabled, no policy” for these tables, and that’s expected.
