# MeadTools

Plan mead, wine and cider recipes, track a batch through packaging and manage ingredients, equipment and finished bottles.

[Open MeadTools](https://meadtools.com/) · [MeadTools Docs](docs/README.md) · [Interactive API](https://meadtools.com/api) · [Release notes](https://meadtools.com/release-notes)

| I want to… | Start here |
| --- | --- |
| Build a recipe or follow a brew | [User Guides](docs/README.md#user-guides) |
| Run an app or change a calculation | [Developer Docs](docs/README.md#developer-docs) |
| Test a feature or prepare a release | [Maintainer Docs](docs/README.md#maintainer-docs) |

## Local development

Use Node.js 22, npm and the root lockfile. For a **fresh** web setup, start Docker first.

```sh
git clone https://github.com/ljreaux/MeadTools.git MeadTools
cd MeadTools
npm ci --legacy-peer-deps
npm run dev:setup
npm run dev
```

Setup initializes local configuration, starts PostgreSQL, pushes the schema and seeds with reset permission. **For an existing database**, use [the returning developer instructions](docs/developer/setup.md#coming-back-after-a-while). The web command starts Next.js on [localhost](http://localhost:3000) and Prisma Studio.

- [Mobile](apps/mobile/README.md) runs with `npm run dev:mobile` and a compatible Expo client.
- [BJCP helper](apps/bjcp-helper/README.md) runs with `npm run dev --workspace @meadtools/bjcp-helper`.
- [Docs](docs/handbook/README.md) build with `npm run docs:build` after install. Open `docs/handbook/index.html` locally. No Docker required.

## Contribute

Open feature PRs against `preview`. Include [documentation updates](docs/maintainer/documentation.md) with behavior changes, [run relevant tests](docs/maintainer/testing.md) and follow the [translation workflow](docs/maintainer/translation-workflow.md). Shared code lives in [16 workspaces](docs/developer/workspaces.md). Start API changes with [the contract procedure](docs/developer/api-contract.md) and database changes with [the ERD guide](docs/developer/database.md).

See [AGENTS.md](AGENTS.md) for repository rules and [agent tooling](docs/developer/agent-tooling.md) for optional integrations.

[MIT license](LICENSE) · [Discord](https://discord.gg/Wbx9DWWqFC) · [Contact](https://meadtools.com/contact)
