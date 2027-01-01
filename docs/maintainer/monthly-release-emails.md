# Product-update email

When a dated release entry reaches production, users who opted in get one email covering it, with a section per shipped product and an unsubscribe link. Nobody sends it by hand. A cron job picks up the newest entry.

## Opt-in

`users.product_updates_opt_in`:

- `NULL`: hasn’t answered the banner yet
- `true`: opted in
- `false`: declined or unsubscribed

Users change it with the account setting or the unsubscribe link. Unsubscribe links are signed with `NEXTAUTH_SECRET`.

## The cron job

`/api/cron/product-updates` runs every five minutes in production only, authorized with `CRON_SECRET`. Each run:

1. Finds the newest dated entry that’s at most seven days old and has at least one shipped product. Mobile-preview-only entries don’t count.
2. Picks opted-in users whose `product_updates_last_emailed_date` is older than that entry.
3. For each user, claims them by setting `product_updates_last_emailed_date` first, rechecks their opt-in, then sends through SMTP (`EMAIL_USER`, `EMAIL_PASS`).

The claim comes before the send, so two overlapping runs can’t email the same person twice. The tradeoff is that a failed or uncertain send is **not retried**. There’s no delivery log. Check the cron’s aggregate counts, and if a batch failed, work out who was affected before doing anything. Resetting claims risks emailing people twice.

## Before publishing

The email footer includes a postal address from `apps/web/lib/product-update-email.ts`. If it’s missing, the job returns `postal-address-needed` and sends nothing.

Publishing an entry starts the email. Before publishing, confirm the release notes are accurate, everything listed is actually available, and the address and sender are configured.
