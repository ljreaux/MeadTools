# Delete a user’s data

The [privacy policy](../../apps/web/public/privacy-policy.html#mcp) promises that a verified request to delete an account, or its MCP connection data, is completed **within 30 days**. The only exceptions are records kept for legal obligations, disputes or abuse prevention.

## Point users to self-service first

Users can delete their own account from **Account → Delete account** on the web or in the app. They confirm with a one-time emailed link that’s good for 30 minutes. In one transaction, deletion:

- removes their brews, readings, devices, inventory, equipment, ratings, private recipes and chat conversations
- removes their MCP connections, tokens and usage records
- removes their Ko-fi link and Apple sign-in
- revokes their Premium and cancels any Stripe subscription. If Stripe can’t cancel it, nothing is deleted and the link still works.
- turns the user row into an anonymized stub (`deleted-<id>@deleted.invalid`, `deleted_at` set). Every authenticated route then answers 401 for that account.

They can choose to keep their public recipes. Those stay up, under the anonymized account. Comments that have replies are kept as well. Admin accounts can’t delete themselves. The code is in `apps/web/lib/account-deletion/`.

Billing and credit ledger records are kept, because they’re financial records.

Use the manual steps below only when someone can’t use self-service, for example they’ve lost access to their email, or when they want only their MCP connection data removed.

## 1. Verify the request

1. Requests come through the [account deletion page](../../apps/web/app/[locale]/account-deletion/page.tsx), the contact form or email. Note the date. The 30 days start once the request is verified.
2. Reply to the account’s email address and wait for confirmation from that mailbox. Don’t act on a request from any other address.
3. Confirm the scope: MCP connection data only, or the whole account. For the whole account, see [Whole-account requests](#whole-account-requests-by-hand).
4. Check for a legal hold or an open abuse case. If there is one, keep only what it needs and note why.

## 2. What gets deleted

Rows keyed to the account in these tables:

| Table | Contents |
| --- | --- |
| `mcp_oauth_sessions` | Connections, permission scope, token hashes, use times. Deleting cascades to `mcp_oauth_consumed_refresh_tokens`. |
| `mcp_oauth_codes` | Short-lived authorization codes. |
| `mcp_access_tokens` | Legacy/static MCP access token hashes. |
| `mcp_draft_handoffs` | Recipe drafts opened from an MCP handoff link. Access expires after 24 hours. The stored row can remain until expired drafts are cleaned up. |
| `mcp_tool_leases` | In-flight tool-call leases for rate limiting. |
| `mcp_tool_usage` | Metadata-only usage records (tool name, result category, duration, time). |
| `mcp_rate_buckets` | The account's rate-limit counter. |

Not per-account and not deleted by this routine: `mcp_oauth_clients` (dynamic
client registrations shared by all users of a client) and
`mcp_registration_budget`. Copies already received by ChatGPT, Claude or another
connected service are outside MeadTools' control; tell the requester to use that
service's privacy controls. Backup copies age out under the general policy.

Deleting sessions immediately disconnects every MCP connection for the account.

## 3. SQL (run in one transaction)

After verifying the requester, look up the account and record its ID. In the
same database session, substitute both the verified ID and email below. The
transaction stops if they fail to match a single account.

```sql
BEGIN;

CREATE TEMP TABLE mcp_deletion_target ON COMMIT DROP AS
SELECT id FROM users
WHERE id = <verified user id> AND email = '<verified account email>';

DO $$
BEGIN
  IF (SELECT count(*) FROM mcp_deletion_target) <> 1 THEN
    RAISE EXCEPTION 'Verified account ID and email do not match';
  END IF;
END $$;
```

Run these counts before and after the deletes.

```sql
SELECT 'mcp_oauth_sessions' AS t, count(*) FROM mcp_oauth_sessions WHERE user_id = (SELECT id FROM mcp_deletion_target)
UNION ALL SELECT 'mcp_oauth_codes', count(*) FROM mcp_oauth_codes WHERE user_id = (SELECT id FROM mcp_deletion_target)
UNION ALL SELECT 'mcp_access_tokens', count(*) FROM mcp_access_tokens WHERE user_id = (SELECT id FROM mcp_deletion_target)
UNION ALL SELECT 'mcp_draft_handoffs', count(*) FROM mcp_draft_handoffs WHERE user_id = (SELECT id FROM mcp_deletion_target)
UNION ALL SELECT 'mcp_tool_leases', count(*) FROM mcp_tool_leases WHERE user_id = (SELECT id FROM mcp_deletion_target)
UNION ALL SELECT 'mcp_tool_usage', count(*) FROM mcp_tool_usage WHERE user_id = (SELECT id FROM mcp_deletion_target)
UNION ALL SELECT 'mcp_rate_buckets', count(*) FROM mcp_rate_buckets WHERE user_id = (SELECT id FROM mcp_deletion_target);
```

```sql
DELETE FROM mcp_oauth_sessions WHERE user_id = (SELECT id FROM mcp_deletion_target);
DELETE FROM mcp_oauth_codes    WHERE user_id = (SELECT id FROM mcp_deletion_target);
DELETE FROM mcp_access_tokens  WHERE user_id = (SELECT id FROM mcp_deletion_target);
DELETE FROM mcp_draft_handoffs WHERE user_id = (SELECT id FROM mcp_deletion_target);
DELETE FROM mcp_tool_leases    WHERE user_id = (SELECT id FROM mcp_deletion_target);
DELETE FROM mcp_tool_usage     WHERE user_id = (SELECT id FROM mcp_deletion_target);
DELETE FROM mcp_rate_buckets   WHERE user_id = (SELECT id FROM mcp_deletion_target);
```

After the second count, run `COMMIT;` separately when every count is zero.
If a check fails, run `ROLLBACK;` and investigate.

## 4. Close out

1. Confirm to the requester that it’s done and on what date, and point them to the AI service’s own privacy controls.
2. Keep a minimal log outside the repository: request date, verification date,
   completion date, scope, and any retained category with its reason. Do not
   record tokens or the deleted data.
3. If the 30-day window cannot be met, tell the requester before it expires.

## Whole-account requests by hand

If someone can’t delete their own account, verify them as in step 1, then run the same purge the self-service flow uses (`purgeAccountData` in `apps/web/lib/account-deletion/purge.ts`) through a reviewed script against production. Don’t write ad-hoc SQL for the whole account, because the purge order matters. Afterward, check that the account’s sign-in returns 401, and confirm completion only for what was actually removed.

Copies held by connected AI services, monitoring providers and backups are outside this purge. Tell the requester about the AI services, and backups age out under the normal schedule.
