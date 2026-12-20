# Server-only database access

MeadTools accesses application data through Prisma. NextAuth and the custom
application access-token checks run at the web/API boundary; they do not create
Supabase Auth identities. Keep the Supabase Data API disabled and automatic
table exposure off in both hosted projects:

The dashboard check on November 1, 2026 covered both environments. Recheck
project settings, server roles, Postgres versions and backup coverage before
a deployment. The repository cannot establish live database configuration.

## Committed migrations

`20261101010000_harden_server_only_database` enables RLS on public application
tables, including November's new tables, revokes API-role/PUBLIC access, fixes
the credit-ledger trigger's search path, and makes future objects created by
the migration role private by default. It does not FORCE RLS, introduce
`auth.uid()` policies, or remove the privileges of independent server roles.
Owners/BYPASSRLS server roles retain their existing access. This does not add
database-enforced per-user isolation to the shared server connection; the app
must continue its ownership checks.

Supabase-managed extension routines are excluded from routine changes. The
migration does not alter managed-role default privileges: keep the dashboard
automatic exposure control off as well. New public functions must deliberately
grant access if a future integration needs them.

`20261101020000_remove_unused_pgjwt` removes an extension unused by the app. It
does not use CASCADE, so database dependencies block removal rather than being
deleted. No tracked pgjwt dependencies or public sign/verify function references
were found in production during the read-only inspection. Recheck both hosted
projects and obtain a verified backup before deployment. The migration tolerates
the extension already being absent on newer projects and local PostgreSQL.

Neither migration performs the Postgres version upgrade, changes credentials,
or modifies the administrative Supabase MCP configuration.

## Release and recovery

For the original November incident see the [recovery record](hardening-migration-recovery.md).
Before a related schema or access change, compare the target migration history with the checkout.

1. Verify an encrypted backup, separate recovery keys and an isolated restore test.
2. Confirm the server connection role remains an owner/BYPASSRLS role, and audit
   other consumers before changing the server-only assumption.
3. Confirm the release's existing sensor-history migration is applied normally;
   do not create its index manually beforehand.

After deployment, check signed-in login, private account reads, credit
reconciliation/idempotency, premium, inventory/equipment, and photo metadata.
Recheck advisers and logs. RLS-without-policy notices are expected for tables
that deliberately deny all API-role access.

Verify the deployment and backup independently. Removing pgjwt only clears an upgrade blocker;
schedule and verify the actual Postgres upgrade separately.
