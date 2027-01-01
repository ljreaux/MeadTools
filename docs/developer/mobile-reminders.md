# Mobile brew reminders

Brew reminders are local notifications that the Mobile app schedules on the phone with `expo-notifications`. Nothing is stored on the server, so a reminder goes off without a connection and never appears on another device. There are two kinds: custom reminders the brewer sets on a brew, and nutrient addition reminders built from the recipe's nutrient schedule.

## Where the code is

All of it is in `apps/mobile/src/reminders/`, plus the screens that use it.

| File | What it does |
| --- | --- |
| `reminder-logic.ts` | Pure rules: the notification payload, parsing it back, which reminders belong to an account or brew, the default time and input checks |
| `brew-reminders.ts` | Talks to `expo-notifications` and the history file: schedule, list, cancel, dismiss |
| `reminder-history.ts` | Pure rules for the history file and the Recent window |
| `nutrient-schedule.ts` | Pure rules for nutrient reminders: default hours, drafts for the form, stale reminders, when the brew moved to Primary |
| `use-brew-reminders.ts`, `use-nutrient-reminders.ts` | React Query hooks, the Primary offer and nutrient reconciliation |
| `reminder-notifications.tsx` | Mounted once in the signed-in layout: cancels other accounts' reminders and routes notification taps |

Screens: `app/(app)/brew-reminders.tsx` (custom reminders, Recent and the nutrient section), `app/(app)/nutrient-reminders.tsx` (the nutrient form) and the brew screen, `app/(app)/(tabs)/brews/[id].tsx`, which shows the passed-reminders row through `BrewPassedReminders` in `brews/brew-detail-ui.tsx`.

## The scheduled notification is the record

Each reminder is one scheduled notification. Its `content.data` carries everything needed to rebuild it: `kind: "meadtools.brewReminder"`, `version: 1`, the account (`userId` and normalized `apiOrigin`), `brewId`, `brewName`, `note`, `at` and the brew's URL. A nutrient reminder adds `nutrient: { index, total }`. `parseReminderData` rejects anything else, so other notifications are ignored. Change the payload by adding a new `version` and keep reading the old one.

The system removes a notification from `getAllScheduledNotificationsAsync` once it fires. To show passed reminders, `brew-reminders.ts` also writes a copy of each reminder to `meadtools-reminders/history.json` in the app's document directory. Writes go through a queue and a temporary file, and a failed write never fails the reminder itself. Copies are removed when a reminder is cancelled or dismissed, and pruned once they are older than `RECENT_REMINDER_DAYS` (7).

A reminder in the history whose time has passed is a passed reminder. It shows under Recent on the Reminders screen and in the brew's "reminders have passed" row until it is dismissed or pruned.

## Account and brew rules

- Reminders belong to the account that set them. `ReminderNotifications` calls `cancelRemindersOutsideAccount` when the account signs out, is deleted or is replaced by another one, which cancels the others' reminders and history. An expired session keeps them: the same person is asked to sign in again, and cancelled reminders can't be restored.
- A notification tap only opens the brew when the reminder belongs to the signed-in account (`reminderTapBrewId`).
- `useCancelBrewRemindersWhen` cancels a brew's reminders and history when the brew is completed or deleted.

## Nutrient reminders

`useNutrientRows` reads the brew's planned nutrient additions (`plannedAdditionRows` rows with `source: "recipe_nutrient"`). Only rows still to be logged get reminders.

- **Defaults.** Three additions get 24, 48 and 72 hours after the brew moved to Primary. Four add 7 days (168 hours). Other counts have no defaults, so the form starts with no time and offers the `QUICK_DAYS` chips.
- **The offer.** Starting primary from the Planned stage panel or the Change stage screen calls `useNutrientReminderOffer`, anchored at that stage change's `measuredAt`. It does nothing if the brew has no open additions or already has nutrient reminders.
- **Reconciliation.** `useNutrientReminders` runs on the brew screen. A reminder, upcoming or passed, goes away once its addition is logged or the plan no longer matches (`staleNutrientReminderIds`). Passed nutrient reminders that remain are the brew's due additions.
- **Taps.** A nutrient notification opens `/brews/[id]` with a `nutrient` parameter. The brew screen then opens that addition's form in `add-entry` if it is still open, or stays on the brew if it was logged.

## Platform notes

- Android uses inexact alarms, so a reminder can arrive a few minutes late. The app doesn't request `SCHEDULE_EXACT_ALARM`. Reminders use the `brew-reminders` channel.
- The `expo-notifications` config plugin in `app.json` sets the Android notification icon and adds the iOS push entitlement. The App ID needs the Push Notifications capability for release builds, even though reminders are local.
- `notificationAccess` and `requestNotificationAccess` wrap the permission. The screens show an Open Settings button when it is denied.

## Change it safely

Keep rules in the pure files and cover them in `apps/mobile/test/reminder-logic.test.ts`, `nutrient-schedule.test.ts` and `reminder-history.test.ts`. Run `npm test --workspace @meadtools/mobile`.

Notifications need a development build on a simulator, emulator or device. To see one fire, set it a couple of minutes ahead and leave the app. On Android, `adb shell dumpsys alarm` lists the scheduled alarms and `adb shell dumpsys notification` shows delivered notifications.
