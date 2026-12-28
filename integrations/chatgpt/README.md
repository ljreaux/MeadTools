# ChatGPT submission candidate

The `meadtools/` directory holds the ChatGPT plugin source. It points at the production MCP endpoint. Packaging is independent of deploying the service.

The [December 13 submission record](../../docs/archive/mcp/mcp-marketplace-readiness.md#e-openai-submission) documents the 0.1.0 upload, tool scan and rejection. OpenAI rejected it in December 2026 because plugins must suit users aged 13–17. Resubmit when OpenAI supports 18+ plugins; manual setup still works. The [recording log](../recording-run-sheet.md#8-production-submission-recording--december-13-2026) covers five positive and three negative cases.

## Before the next submission

- Verify the reviewer can open the HTTPS recording in `review.demo_recording_url`. Compare it with the current cases and authorized tools.
- Compare the published [privacy notice](../../apps/web/public/privacy-policy.html#mcp) with the [deletion procedure](../../docs/maintainer/data-deletion.md).
- Confirm the publisher, countries, domain challenge and commerce settings. The existing-account workflow offers no purchases through the plugin.
- Recheck OAuth with and without account-read consent. Review [tool discovery](../../docs/archive/mcp/mcp-calculators.md#verify-tool-discovery) and test cases against the exact package under review. Keep reviewer credentials in secure portal fields.

## Completed assets and downloadable drafts

The 512 × 512 `assets/logo.png` and 128 × 128 `assets/composer-icon.png` are
transparent PNG exports from `apps/web/public/assets/logoOnly.png`, made with
standard resizing/padding at Larry's explicit request. The original artwork is
unchanged apart from uniform resampling; the square canvas uses 82% width for
the mark. Both are well below 5 MiB. Light/dark backgrounds and a 48px composer
example were visually inspected. No generated redesign or Expo placeholder is
included. Separate dark assets remain optional and are not selected.

From the repository root, run:

```sh
npm run mcp:package --workspace @meadtools/web
```

Output goes to the ignored `release-drafts/mcp-marketplaces/` directory:

- `meadtools-chatgpt-0.1.0-draft.zip`: the upload-shaped package with only
  `plugin.json`, `mcp.json`, the two icons and the brewing skill with its agent metadata.
- `meadtools-chatgpt-0.1.1-workspace-test.zip`: separate workspace test package.
- `meadtools-claude-preparation-draft.zip`: listing worksheet, original-brand
  icon, review materials and draft cases. This is a convenient preparation kit,
  not a file Claude requires for its remote-connector submission.
- `inventory.json`: archive entry lists, sizes, SHA-256 checksums and known gaps.

For official submission preparation, run `npm run mcp:package --workspace @meadtools/web -- --no-public` and use the
`-draft.zip`, which retains review/publication metadata and complete production
OAuth configuration. Private app bindings and private account tests are not
submission validation. See the [submission diagnosis](../../docs/archive/mcp/mcp-plugin-distribution.md#official-chatgpt-submission-diagnosis--december-11)
for the confirmed missing-OAuth-fields defect and the limits of the earlier
private-plugin workaround.

The builder also prepares customer preview downloads named
`meadtools-chatgpt-0.1.0.zip` and `meadtools-claude-0.1.0.zip`, copies them to
`apps/web/public/downloads/mcp/`, and the existing setup guide links to them.
The ChatGPT customer copy omits store review/publication materials; its upload
flow remains permission-dependent. Larry confirmed November 7 that both plugin
installs, sign-in, tool discovery and invocation work. Exact builds/package
hashes were not supplied. The Claude copy is a real
plugin archive, distinct from the earlier reviewer preparation kit. Its extracted
contents pass Anthropic's local validator. Installation and OAuth/tool invocation
are separate checks; the dated submission record covers the reviewed upload.
See [distribution options](../../docs/archive/mcp/mcp-plugin-distribution.md).

The builder validates image dimensions/type/size and listing/case limits, uses
explicit file inventories, builds fresh archives, checks ZIP integrity and
reopens the saved manifest to verify its exact content. It does not claim portal
acceptance, record a demo, call a provider or include reviewer credentials.
Archive entry times, permissions and ZIP timezone are normalized so rebuilding
unchanged source produces identical bytes. `npm run test:mcp-packages --workspace @meadtools/web` verifies
this across two timezones and checks the distinct install formats. Tests use
temporary output folders with `--no-public`, leaving public downloads untouched.

## Package validation — November 7

The manifest passes the published Agent Plugins 1.0 JSON Schema; its listing
lengths and five/three review-case counts pass local inspection. The portable
MCP schema rejects the per-server `extensions` key, even though the current
[OpenAI package guide](https://developers.openai.com/plugins/build/plugins#configure-mcp-authentication)
documents OAuth configuration at that exact location. The portable transport/URL
configuration passes when that vendor extension is excluded from the schema
check. The full authored `mcp.json` is **not** claimed to pass that schema.
Preserve explicit documented DCR settings; verify acceptance and imported OAuth
behavior with the actual portal validator before final packaging/submission.
Do not silently drop auth configuration to manufacture a passing schema result.

## Consent and OAuth

Use automatic dynamic client registration and metadata discovery. No client
secret, account credentials or personal bearer token belongs in `mcp.json`.
Explicit scopes are omitted so discovery can advertise both `mcp:tools` and
`mcp:account:read`. The normal MeadTools consent page defaults to basic tools;
owned reads require the user's explicit opt-in. Verify that the portal's saved
connection requests both capabilities and that declining optional account reads
still yields the basic inventory. Do not put the account-read scope into a
mandatory base-scope list just to make the fifth review case work.

Before final packaging, run the applicable official schema/package validation,
verify listing lengths, all four policy/support links, icon files, five positive
and three negative cases, recording URL, publication settings and inventory.
Build a ZIP from the contents of `meadtools/` with `plugin.json` at the archive
root. Keep this README, private credentials, `.app.json`, environment files,
dependency folders and generated portal bindings out of the authored upload.
Inspect the archive itself. Upload, submit, and publish are separate later steps.
