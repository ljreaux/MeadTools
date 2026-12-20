# Premium administration (#670)

The first deliverable adds `/admin/premium` and a Premium section on each
existing admin user page. Server routes independently call `verifyAdmin` before
reading or changing data. Staff routes remain excluded by `/admin/*` in the
public OpenAPI configuration; runtime contracts are generated and verified.

## Snapshot definitions

All counts are **unique accounts**, computed from one repeatable-read snapshot.
The access decision uses `resolvePremiumAccess` from `premium-domain`:
`revoked_at IS NULL` and `paid_through > asOf`. The exact paid-through instant
is expired. Manual grants are entitlement, not evidence of collected revenue.
Unknown sources are excluded consistently with `getPremiumAccessStatus`.

- Current entitlement: at least one current source, independently of account
  activity, payment restrictions or the environment's Premium feature gate.
- Effective access: current entitlement, active account, no payment restriction,
  and `PREMIUM_ACCESS_ENABLED=true`, matching the shared account access adapter.
- Blocked: current entitlement without effective access, including the feature
  gate. This is not an expiration or loss of paid time.
- Expiring: the account's **last** current source ends in `(asOf, asOf + 30 days]`.
  It is a projected term end, not a prediction that renewal will fail.
- Expired/revoked: no current source and at least one expired unrevoked/revoked
  source respectively. These categories may overlap for mixed source histories.
- Renewal canceled: a currently entitled Stripe source with a renewal
  cancellation flag on a subscription that is not already canceled. This does
  not remove current paid access.
- Needs attention: a payment restriction, provider problem status (`past_due`,
  `unpaid`, `incomplete`, `incomplete_expired`, `paused`), payment recovery with
  `review_required` status, or an undelivered due allowance on an unstopped
  schedule. Due does not prove worker failure; it can be awaiting its normal
  fifteen-minute worker or blocked by account/payment conditions. Stopped
  schedules are visible in invoice history and existing recovery tools.

Current source counts overlap. Monthly/annual/unknown interval partition current
Stripe accounts using the latest recorded paid invoice for the **linked
subscription**. No provider read is performed, so these are recorded intervals,
not live Stripe guarantees. A scheduled interval change is shown separately.
Grandfathered Ko-fi is a subset of current Ko-fi accounts with a grandfathered
link. Summary links apply the matching current-source/status filters.

The membership list includes past source rows, supports source, interval,
entitlement/status, grandfathered, email, username and exact account-ID search,
and returns 25 accounts per page in stable ID order. Empty or out-of-range
pages normalize to a valid page. Summary counts remain global rather than
changing with list filters. The initial implementation projects the membership
population in memory inside the read transaction; its cost grows with retained
memberships and invoice history. Move aggregation/pagination into equivalent
SQL projections if measured population/query cost warrants it, preserving the
shared-domain boundary cases and deterministic checks.

## Reporting and accounting limitations

The default reporting window is the preceding 30 days. User-selected dates are
UTC midnights with an inclusive start and **exclusive end**. Snapshot counts and
list filters do not depend on this window.

- First recorded accounts: accounts whose earliest retained membership
  `created_at` falls in the window. This includes manual grants and imported or
  linked memberships; it is not a reliable new-paying-customer metric.
- Current terms ending: unique accounts with an unrevoked retained source's
  current `paid_through` in the window. A later renewal overwrites that term,
  so this is not a historical expiration event or account churn.
- Stripe invoices and Ko-fi receipts count verified paid records with `paid_at`
  in the window. They include renewals but cannot reliably distinguish every
  first purchase from a renewal: collection began after some memberships, Ko-fi
  receipts can be linked later, and neither provider has a complete retained
  subscription lifecycle event log here.
- Collections sum actual recorded `amount_paid_cents`/`amount_cents`, separately
  by source and currency, including verified unlinked Ko-fi receipts. Stripe
  invoice ingestion validates USD; its table has no separate currency column.
  Manual grants contribute zero. These totals are not MRR/ARR, payout amounts,
  fee-adjusted proceeds, or a complete accounting report.
- Stripe refunds are **cumulative recorded refunds on invoices paid in the
  selected window**, not refunds issued in that window. The cumulative field
  has no complete refund timestamp history. Ko-fi refunds are unavailable.
- Historical cancellation, new paid member, renewal-rate and churn reports
  require backfilled lifecycle events/coverage definitions; this release
  deliberately does not infer them from mutable membership rows.

User details show the latest 50 Stripe invoices, 50 applied Ko-fi receipts and
50 operator decisions. Current account flags include all retained invoice
allowances/recovery records, independent of that display limit.

## Manual changes

An administrator selects grant, extend or revoke, enters a nonblank reason,
reviews the target and old/new dates, then explicitly confirms. Dates entered
in the manual form are UTC. Grant applies to absent, expired or revoked manual
terms; extend strictly increases an active manual term; revoke immediately
revokes only the active manual source.

The service takes the same user-row lock used by billing and allowance delivery,
checks the reviewed `updated_at` (or absence), and writes the manual term and
append-only decision atomically. A UUID operation ID binds retries to the exact
actor, target and validated request. Conflicts fail without mutation. No Stripe
or Ko-fi source, subscription, allowance, credit account or credit ledger is
written. Existing source overlaps can keep effective access after manual
revocation. The audit records actor, target, action, reason, request, before/after
snapshots and timestamp. The reviewed production migration rejects audit updates
and deletes and denies direct API-role access. As with other local SQL-only
constraints, schema push alone does not install those trigger/RLS protections.

Use the server-generated Stripe dashboard links for provider-managed billing
work; they respect test/live mode. Existing `/admin/chat-access` workflows handle
payment recovery, restrictions and explicit credit allocation. This change does
not perform provider calls or issue credits as a side effect of entitlement.

## Validation

Run domain, contract, i18n and web checks, plus contract/OpenAPI and ERD generation.
The PostgreSQL suite refuses any URL except the dedicated loopback database
`meadtools_admin_premium_test`; it truncates test users there. Set both Prisma
URLs to that database, schema-push it, and test the new migration by replacing
only its empty audit table with the migration SQL. Then run:

```sh
npm run test:admin-premium --workspace @meadtools/web
```

The Quality workflow creates a separate disposable database, deploys all migrations
and runs this suite alongside the existing PostgreSQL checks.

The suite covers transaction rollback/conflicts, identical concurrent retries,
provider/credit isolation, append-only audit enforcement, aggregation and
currency separation, time boundaries, filtering and real admin authorization
for every new route. It uses no payment provider or model calls.

## Other admin capabilities: initial inventory

| Area | Existing support | Priority and gap |
| --- | --- | --- |
| Premium | New overview/list/user controls | First deliverable; lifecycle/revenue coverage limits above |
| Users | Search, edit, delete, password reset | Support: account activity, deletion/retention review and broader actor/reason audit need a separate scoped change |
| Chat and credits | Usage/cost reports, access grants, credit changes, payment recovery | Existing tools are linked from Premium reporting and user details; reuse them rather than duplicating billing recovery |
| Brews and recipes | Admin lists/details and maintenance rebuild | Preserve existing workflows |
| Catalogs | Yeast, ingredient and additive management | Existing workflows; no changes needed for this deliverable |
| Uploads and covers | Owner workflows and scheduled cleanup | Follow-up candidate: admin storage/cleanup health and failed-job summaries; avoid exposing private photos by default |
| Equipment and inventory | Owner management and audit histories | Follow-up candidate: scoped support diagnostics and reconciliation health; no unscoped operator stock mutation |
| MCP integrations | Account connection management and local operational runbooks | Follow-up candidate: aggregate OAuth/tool health and revocation diagnostics with least-data access |
| Product update email | Consent, release sender and cron | Follow-up candidate: delivery/skip/failure summaries preserving consent and recipient privacy |
| BJCP helper | Public classification/chat and pricing/control data | Follow-up candidate: quota/failure and catalog management visibility |

These unrelated follow-ups need their own acceptance criteria and prioritization;
this document records the inventory without expanding the Premium implementation
into private content viewers or new support permissions.
