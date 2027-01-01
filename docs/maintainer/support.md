# Account and billing support

Start with the account, what the person expected and roughly when it happened. Look things up in the [admin console](admin.md). Never ask for a password, token, sign-in link or full card details, and keep payment history in the support system rather than in tickets or PRs.

## Common reports

**“I paid but don’t have Premium.”** Open the user in **Admin → Users** and look at the Premium section. Premium works only when all of these are true:

- there’s a current source (a Stripe subscription, an annual plan or a manual grant) with `paid_through` in the future and not revoked
- the account is active
- there’s no payment restriction
- `PREMIUM_ACCESS_ENABLED` is on in that environment

“Blocked” in the admin view means they’re entitled but one of the last three conditions fails. That’s not the same as expired. Also check that they’re signed in with the email they paid with. A second account under another email looks exactly like missing Premium.

**“My chat credits look low.”** Compare their balance with their recent chat activity. Annual plans get their included credits in monthly grants, not all at once. Check that the last grant arrived on schedule. See [Annual Premium](../developer/premium.md#monthly-credits-on-annual-plans).

**“My plan change didn’t happen.”** A switch between monthly and annual takes effect at the next renewal. Check the pending change and the renewal date before assuming something broke.

**“Claude or ChatGPT can do calculations but can’t see my brews.”** The connection was approved without permission to read their account. They need to reconnect and allow reading their recipes and brews. Billing changes won’t fix this. See [Chat and MCP](../developer/assistant.md).

**“I got an email I didn’t expect.”** Check their product-update opt-in and which release triggered it. Don’t resend anything. See [Product-update email](monthly-release-emails.md).

## Changing someone’s access

Grant, extend or revoke manual Premium from the user’s page in **Admin → Users**. See [Premium and billing](../developer/premium.md#admin-changes) for what each action does. Changes are audited and need a reason. If you’re not sure a change is right, ask before making it. Afterward, confirm the result in the admin view and note what you did in the support case.

Ko-fi supporters link their account from the Premium page. If a link didn’t take, see [Ko-fi](../developer/premium.md#ko-fi).

## Account deletion

Verified deletion requests follow the [data deletion runbook](data-deletion.md). It lists where a user’s data lives, including connected AI clients. Check all of those before telling the person it’s done.
