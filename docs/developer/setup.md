# Run MeadTools locally

Use Node.js 26, npm and Docker for local development. Mobile CI uses Node.js 22 to match Expo’s build images. Everything installs from the root lockfile into one checkout.

## First run

```sh
git clone https://github.com/ljreaux/MeadTools.git
cd MeadTools
npm ci --legacy-peer-deps
npm run dev:setup
npm run dev
```

`dev:setup` copies `.env.example` to `.env.local` (and into `apps/web/`), starts PostgreSQL 16 in Docker on port `54329`, pushes the Prisma schema and seeds the database. `npm run dev` generates the Prisma client, starts Next.js on [localhost:3000](http://localhost:3000) and opens Prisma Studio.

The seed creates an admin and a regular user from `ADMIN_EMAIL`/`ADMIN_PASSWORD` and `USER_EMAIL`/`USER_PASSWORD` in `.env.local`, plus the ingredient, yeast and additive catalogs, BJCP classifications and a few sample recipes and brews. Set those four values before running setup if you want to choose the sign-in details.

Optional services (email, Stripe, AI providers) are configured through further variables in `.env.example`. The app runs without them. Features that need them report an error when used.

## Everyday commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Web app with Prisma Studio |
| `npm run db:up` / `npm run db:down` | Start or stop the database container. Data is kept. |
| `npm run db:push --workspace @meadtools/web` | Apply `schema.prisma` changes to the local database |
| `npm run db:reset` | **Deletes the local database volume**, recreates it, pushes the schema and reseeds |
| `npm run dev:mobile` | Start Metro for the mobile dev client. See the [mobile README](../../apps/mobile/README.md). |
| `npm run dev --workspace @meadtools/bjcp-helper` | Start the BJCP helper with Vite. See its [README](../../apps/bjcp-helper/README.md). |
| `npm test` | Package and web tests (mobile and the BJCP helper have their own) |
| `npm run typecheck` | Generate Prisma and typecheck every workspace |
| `npm run docs:dev` | Rebuild these docs on save |

[Testing](../maintainer/testing.md) lists the focused test command for each package.

## Coming back after a while

Start Docker, then `npm run db:up`. If `schema.prisma` changed since you last ran it, run `npm run db:push --workspace @meadtools/web`. If Prisma warns about data loss, stop and read the change before accepting.

`db:reset` and `dev:setup:reset` remove all local data. Don’t use them to fix a connection error. Check that the container is healthy (`docker ps`), that `DATABASE_URL` points at port `54329` and that nothing else is using port 3000.

## Point the mobile app at your machine

The mobile app reads its API from `EXPO_PUBLIC_MEADTOOLS_API_URL`. For a local backend, put it in a git-ignored `apps/mobile/.env.development.local` and restart Metro. A physical device needs your computer’s LAN address, not `localhost`.

## Opening a PR

Branch from `preview` and target `preview`. `main` is the production branch and is updated by the monthly release. Run the focused tests for what you touched, then `npm run typecheck`. If you changed an API route, follow [Add or change an API route](api-contract.md). Update the user guide or developer page for the behavior you changed in the same PR. See [Update MeadTools Docs](../maintainer/documentation.md).
