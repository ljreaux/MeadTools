# Premium and billing

Paid Premium costs $5 a month or $50 a year. It unlocks Premium features on the web and the MCP server, and includes 1,000 hosted chat credits each month. The mobile app is free and doesn’t sell Premium. A user who already has Premium gets it on mobile too.

## Is this user Premium?

Every check goes through `getPremiumAccessStatus` in `apps/web/lib/db/premium-access.ts`. Don’t query memberships yourself.

A user can have several memberships in `premium_memberships`, one per source:

| Source | Comes from | `paid_through` |
| --- | --- | --- |
| `stripe` | A Stripe subscription, monthly or annual | The end of the paid period, updated by webhook |
| `kofi` | A Ko-fi payment the user linked to their account | 35 days after the payment (`kofiPaidThrough`). Ko-fi only reports payments, so this gives renewals a few days’ grace. |
| `manual` | An admin grant | Whatever the admin set |

`resolvePremiumAccess` in `@meadtools/premium-domain` says the user is **entitled** if any membership isn’t revoked and has `paid_through` in the future. `premiumEnabled`, the value features should check, also requires:

- an active account
- no payment restriction on the credit account
- `PREMIUM_ACCESS_ENABLED=true` in that environment

The admin views call “entitled but not enabled” **blocked**. It’s a different thing from expired.

## Stripe subscriptions

The code is in `apps/web/lib/billing/` (`premium-checkout-session.ts`, `stripe-premium.ts`, `premium-plan-change.ts`, `premium-portal.ts`) and the webhook in `apps/web/app/api/webhooks/stripe/`.

- **Buying:** the account page starts Checkout. The server checks the configured price, amount and interval. A checkout request with no body is monthly, which older clients rely on.
- **Access:** only the webhook creates or extends membership, after verifying the signature. The success redirect does nothing.
- **Switching monthly ↔ annual:** takes effect at the next renewal, with no proration, using a Stripe subscription schedule. The user can withdraw a pending switch. The Stripe key needs **Subscriptions: Write** for this. Without it, switching fails with 403 `more_permissions_required` while checkout still works.
- **Cancelling:** keeps access, and the monthly credits, until the paid period ends.

## Monthly credits on annual plans

An annual invoice doesn’t grant 12,000 credits up front. It creates twelve rows in `premium_stripe_allowances`, one per month, anchored to the invoice start date. Short months clamp, so January 31 is followed by February 28, then March 31. The `premium-allowances` cron delivers whichever ones are due every 15 minutes.

Delivery locks the user row (the same lock invoices, refunds and disputes take), writes a ledger entry with a key unique to that invoice and month, and marks the allowance delivered, all in one transaction. Running it twice can’t double-grant.

- **Full refund:** stops future grants and reverses the included credits delivered for that invoice.
- **Partial refund:** stops future grants and opens a case for an admin to review.
- **Dispute:** pauses delivery through the payment restriction.

Locally, cron jobs don’t run. Deliver due allowances with:

```sh
npm run premium:allowances --workspace @meadtools/web
```

It refuses to run against a remote database.

## Ko-fi

Ko-fi supporters link their account from the Premium page. MeadTools emails a one-time link to their Ko-fi email, and opening it claims the link (`apps/web/app/api/account/premium/kofi/`). The Ko-fi webhook (`apps/web/app/api/webhooks/kofi/`) records payments using `KOFI_VERIFICATION_TOKEN`. Ko-fi payments identify the payer by an email HMAC using `KOFI_EMAIL_DIGEST_SECRET`. Changing the secret without migrating the digests breaks existing matches.

## Admin changes

Admins grant, extend or revoke **manual** Premium from the user page. It requires a reason and a confirmation step. `planManualPremiumChange` validates the change. Every change is written to `premium_manual_changes`, which the production migration makes append-only. Manual changes never touch Stripe, Ko-fi or credits, so revoking a manual grant doesn’t remove Premium from someone who also pays through Stripe.

## Configuration

| Variable | Purpose |
| --- | --- |
| `PREMIUM_ACCESS_ENABLED` | Premium features work at all |
| `PREMIUM_SUBSCRIPTIONS_ENABLED` | Base switch for both plans. Checkout also requires Stripe credentials and a valid monthly price ID. |
| `PREMIUM_ANNUAL_SUBSCRIPTIONS_ENABLED` | Also enable annual sales with a separate annual price ID. Turning this off leaves existing annual plans in place. |
| `PREMIUM_MCP_ENABLED` | Kill switch for the MCP server |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe access, shared with credit purchases |
| `STRIPE_PREMIUM_PRICE_ID`, `STRIPE_PREMIUM_ANNUAL_PRICE_ID` | The monthly and annual prices |
| `STRIPE_PREMIUM_PORTAL_CONFIG_ID` | Billing portal configuration, set to cancel at period end |
| `KOFI_VERIFICATION_TOKEN`, `KOFI_EMAIL_DIGEST_SECRET`, `PREMIUM_KOFI_JOIN_URL` | Ko-fi linking |
| `PREMIUM_KOFI_GRANDFATHER_CUTOFF` | A linked Ko-fi supporter with a payment before this date is marked `grandfathered` |

## Tests

```sh
npm run test:premium-domain
npm test --workspace @meadtools/web
npm run test:premium-foundation --workspace @meadtools/web
npm run test:admin-premium --workspace @meadtools/web
```

The last two run against PostgreSQL and refuse any database except their own disposable local one (`meadtools_premium_foundation_test` and `meadtools_admin_premium_test`), because they delete users. They mock Stripe. To check real Stripe behavior, use Stripe test mode with a test clock, never production.
