# Log readings with no signal

Plenty of people ferment in a basement, garage or closet where phone reception drops out. The MeadTools app lets you log a reading right next to the fermenter and sends it once you’re back in range. This page covers the usual routine and what to do if an entry doesn’t show up.

## Before you go downstairs

Open the brew in the app while you still have a connection. Then leave the app running in the background instead of closing it, so the brew, its last reading and its current stage are still there when you’re offline. After a restart the app needs a connection once to load your brews. Entries you already saved stay on the phone either way.

With no signal, you can save **readings, notes, tastings, additions and stage changes**. Wait until you’re back online to edit or delete an existing entry, deduct stock or record bottling.

## Take the reading

1. In the brew, tap **Add entry**, then **Gravity**.
2. Keep **Reading** selected for a routine check. Make sure the unit is right and type the value with the decimal point, for example `1.050` (or `1,050`). Typing `1050` without the separator won’t save.
3. Tap **Save entry** once.

The reading appears on the brew’s **Timeline** tab marked **Waiting to sync**. It’s saved on your phone. Upstairs, the app sends it automatically and the label changes to **Synced**.

If this reading is the batch’s starting or finishing gravity, use **Log OG** or **Log FG** instead of **Add entry**. Those count toward what the tracker needs before you can [move to secondary](brews.md).

## If an entry hasn’t synced

Check the entry on the phone you used to enter it, not on the web. If the brew says an entry isn’t synced yet, tap that message or the **Timeline** tab. Your brew list also marks brews with entries that haven’t synced. The label on the entry tells you what to do.

| Label                                  | What to do                                                                                                                           |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Waiting to sync / Offline              | Get back in range. It sends on its own.                                                                                              |
| MeadTools is unavailable               | Nothing. It retries automatically.                                                                                                   |
| Syncing…                               | Wait. You can’t retry or discard while it’s sending.                                                                                 |
| Sync could not be confirmed            | Tap **Retry now** on that entry.                                                                                                     |
| Not synced. Sign in again              | Sign in with the same account you used when you saved it.                                                                            |
| The brew’s stage was changed elsewhere | Someone (or you, on the web) already moved the batch. Discard this stage change, check the current stage and choose again if needed. |
| Synced                                 | It’s on the server. Refresh the brew on your other device.                                                                           |

**Retry the entry instead of typing it again.** If the signal dropped just as the reading was sent, MeadTools may already have it. **Retry now** on the same entry checks for that, so you won’t get a duplicate. Adding the reading again creates a second entry, even if the number is the same.

**Discard** deletes the unsent copy from your phone. If you still want the reading, write down the value and time first.

Missing readings from a wireless hydrometer have a different cause. See [Follow a batch with a wireless hydrometer](hydrometers.md#if-readings-stop).
