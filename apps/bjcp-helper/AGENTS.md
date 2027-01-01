# BJCP helper

Standalone React/Vite frontend. Use the root npm lockfile and workspace commands;
do not add a second package lockfile or restore Bun as a prerequisite.

- Preserve the 2026 form and the lazy-loaded 2015 legacy wizard.
- Use `src/lib/api.ts` for the public backend origin in both editions and chat.
- Keep provider keys, account authentication and persistence on the backend.
- Preserve `bjcp-mead-helper:2026` storage and `#mead=` share compatibility.
- Tests use fake responses. Live model calls require explicit spend approval.
- Run workspace `typecheck`, `lint`, `test`, and `build` before handoff.
- How it works and its server API: `../../docs/developer/bjcp.md`. Hosting: `../../docs/maintainer/operations.md`.
