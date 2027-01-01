# Mobile Account verification

## Profile, username, and avatar (#602) — November 25, 2026

Tested on the iPhone 18 Pro simulator (iOS 27.0) with the Expo development
client, the local web server, and the existing seeded user in the local
development database.

| Check | Result |
| --- | --- |
| Signed-in profile | The Account tab showed the seeded email and existing public username. The Google avatar setting was hidden on the password-only account. |
| Username validation and save | A whitespace-only entry showed “Enter a public username.” A padded valid entry saved as **MeadTools iOS Profile**. The app showed confirmation, the database held the trimmed value, and the value appeared after relaunch. |
| Google avatar | A temporary Google link and local image URL exposed the switch on the same seeded account. Turning it on saved the preference and displayed the image. The switch remained on after relaunch. Turning it off saved again and removed the image. Google OAuth itself was outside this check. |
| Android device | Pending. |

The Google fixture fields were restored after testing. The seeded user's public
username remains **MeadTools iOS Profile** for review.

Mobile tests, lint, and typecheck passed, along with shared API client and API
contract tests and typechecks and i18n tests. Regenerating the contracts and
OpenAPI updated the generated types and aliases. The published OpenAPI spec
stayed the same.

## Premium and credit status (#603) — November 25, 2026

Tested on the iPhone 18 Pro simulator (iOS 27.0) with the Expo development
client and seeded user in the existing local database. The local web server
was restarted with Premium access enabled to exercise the active state.

| Check | Result |
| --- | --- |
| Active | The restored manual membership showed its local access-through date. |
| Expired | After temporarily moving the membership end date into the past, **Refresh account status** showed **Your Premium access has expired.** |
| Free | The same refresh showed **Free account** while the membership was temporarily marked revoked. |
| Membership recorded, access disabled | Before enabling Premium on the local server, the app showed that benefits were currently unavailable. |
| Prompt credits | The seeded balance of **1,000** remained visible in every state. The card exposed a refresh action and displayed no prices or purchase controls. |
| Android device | Pending. |

The seeded membership's original end date and revocation state were restored.
The credit ledger required no test changes.

Mobile tests, lint, and typecheck passed. Web tests and typecheck passed. The
API client and contract tests and typechecks, i18n tests, and Premium domain
tests passed. Contract and OpenAPI
regeneration produced no file changes. The Premium and credit endpoints remain
excluded from the public API reference.

## Product-update email preferences (#604) — November 25, 2026

Tested on the iPhone 18 Pro simulator (iOS 27.0) against the seeded account
in the existing local development database. The final email-only build was
rechecked after removing all-device sign-out.

| Check | Result |
| --- | --- |
| Product-update email preference | Opt-in and opt-out each showed save confirmation. The existing account API and database confirmed both changes. The seeded account was returned to its original opted-out setting. |
| Android device | Pending. |

Seeded sign-in and the existing release-email GET and PATCH passed against
the local backend. Mobile tests, lint and typecheck and API client, API
contract and i18n checks passed.

## Account deletion request draft (#605) — November 26, 2026

| Check | Result |
| --- | --- |
| iOS Simulator | Cancel dismissed the account dialog. Continuing opened the local MeadTools request form in Safari. |
| Web form | With the contact endpoint stubbed locally, a failed request showed an error and kept both fields available for retry. A successful retry showed confirmation and cleared the fields. The stub checked the expected request payload both times. |
| Form before JavaScript loads | The fallback uses POST so the browser keeps the name and email out of the URL. |
| Android device | Pending. |

The test used synthetic contact details. The stub sent no email and no
account was deleted. Support inbox delivery and whole-account erasure were
outside this check.

## Android pass — November 27, 2026

Tested at `60a40ae5` on the Medium Phone API 36.1 emulator with a native debug
client, Metro started with a clean cache, the local web server, and the existing
seeded account in the normal local database. Unless a row says otherwise, every
check used the real local backend.

| Check | Result |
| --- | --- |
| Signed-in profile | Pass. Showed the seeded email, the public username **MeadTools User**, Premium status, 494 prompt credits, and the email preference. The Google avatar setting was hidden on the password-only account. |
| Username validation | Pass. A whitespace-only entry showed “Enter a public username.” and sent no request. |
| Username save and persistence | Pass. `␣␣MeadTools Android Profile␣␣` saved through `PATCH /api/auth/account-info` and showed confirmation. The database held the trimmed value, and the value was still shown after a force stop and relaunch. The original **MeadTools User** was then saved back through the app. |
| Save button accessibility | Fixed, then pass. After a save, Android kept "busy" as the button description. The button now has an explicit label, like Start Brew in `new-brew.tsx`. After the restoring save, it read “Save username”. |
| Google avatar | Pass with fixture. A temporary `google_id` (`local-606-avatar-fixture`) and a local image URL exposed the switch on the same account. Turning it on saved, showed confirmation, and displayed the image beside the email. The switch was still on after relaunch. Turning it off saved and removed the image. The original Google fields (none, switch off) were restored. Google OAuth and a real Google image host were not checked. |
| Premium active, expired, and free | Pass. A temporary manual membership on the test account (`local-601-premium-cost-check`, shared with the recipe cost check and removed afterward) showed “Premium is active through Nov 29, 2026.” After its end date moved into the past, pull to refresh showed “Your Premium access has expired.” After it was revoked, pull to refresh showed “Free account.” |
| Prompt credits | Pass. 494 credits remained visible in all three states, with no prices or purchase controls. The ledger was not recomputed independently. |
| Product-update email | Pass. Opt-in and opt-out each saved through `PATCH /api/account/release-emails` and showed “Product update preference saved.” The database changed from `false` to `true` and back to `false`, the original setting. |
| Deletion dialog | Pass. Cancel dismissed the dialog and kept the app in front. Open Request Form opened Chrome at the local `/account-deletion` page, which showed empty name and email fields. Nothing was submitted, and Back returned to the app. |
| Support inbox delivery | Pass. With approval, one clearly labelled test message (“TEST ONLY — please ignore … not an account deletion request”) was sent from the local web contact form. The contact form uses the same `/api/contact` endpoint and support inbox as the deletion form. The real SMTP server accepted it: the endpoint returned 200 after a 3.6-second send, and the page showed “Your message has been sent!” The deletion form itself was not submitted, because its fixed message reads as a real deletion request. Larry confirmed that the message arrived in the support inbox. |

Mobile tests (112) and the Mobile typecheck passed with the label fix.

## Account sections and the Chat tab (#690) — December 18, 2026

Account moved out of the tab bar into a sheet opened from an account button in
each tab's header, and AI chat took its tab (Android shows at most five). The
sheet lists Profile, Premium and credits, and Product updates by email, each on
its own screen, then sign out and the deletion request. Tested against the
local web server and the seeded account, in English.

| Check | Result |
| --- | --- |
| iPhone 18 Pro (iOS 27.2) | Pass. Tabs read Brews, Recipes, Inventory, Tools, Chat. The account button leads each tab's header, beside Recipe Builder on Recipes. Account opens as a sheet; Premium and credits opened its screen with Premium status and prompt credits. Done closed the sheet (checked with Done briefly moved to the left, since the dev client's floating tools button covers the top-right corner). |
| iPad Pro 13-inch (M5) (iPadOS 27.2) | Pass. The floating tab bar shows the five tabs. Beside the list, the account button leads the list pane's heading; at its end the floating tab bar covered it, so it moved. The sheet opens as a form sheet, and Done closes it. Chat shows its account button in the header. Logout from the sheet went straight to Login, and signing in again returned to the tabs. |
| Chat opens ready to type, iPhone 18 Pro | Pass. The Chat tab opens on a new conversation with the message field and the credit balance under it; the old landing page and its credit activity are gone. The header's history button opens Conversations (search, Active and Archived, New conversation). A conversation's header gains New conversation, which returns to the blank conversation. Credit activity now shows under Premium and credits in Account. |
| Chat opens ready to type, iPad Pro 13-inch (M5) | Pass. Chat shows the conversation list beside a new conversation, with New conversation first. Choosing one swaps the pane in place and marks it in the list; New conversation returns the pane to a blank conversation. |
| Android phone emulator (API 36) | Pass. Five tabs including Chat, the account button in the header, the sheet with the three sections, and Back closing it. No layout warnings after a cold start. |

Not checked: German, because the new strings ("Chat", "Profile", "Premium and
credits", "Done") arrive through Weblate after merge; until then German shows
them in English. The Profile and email screens reuse the earlier components
unchanged and were opened but not edited.

Not sent: a first message from the new-conversation screen, which would start a
real model turn. The conversation is created when that message is sent, and its
thread sends it on opening; a unit test covers the one-time handoff. The chat
layout change was not checked on Android; the same screens run there, and the
Android export builds.

## Sign-in screen links and the Google no-account message (#658) — December 19, 2026

The sign-in screen links to the web's password reset and privacy policy pages
in the app's language (English without a prefix, German under `/de`), opened in
the system browser. Google sign-in shows its own message when the server finds
no MeadTools account for the Google address (404) instead of the generic
failure. Tested against the local web server.

| Check | Result |
| --- | --- |
| iPad Pro 13-inch (M5) (iPadOS 27.2), English | Pass. "Forgot your password?" and "Privacy policy" show under Google sign-in; the first opened `/reset` in Safari, showing the reset form. |
| Same, German | Pass. The links read "Passwort vergessen?" and "Privacy policy" (German arrives through Weblate); the privacy link requested `/de/privacy-policy`, which the web serves in English only. |
| Sign-in afterwards | Pass. Password sign-in with the local account returned to the tabs. |
| Google no-account message, iPad | Pass (tried by Larry). Google sign-in with an address that has no local MeadTools account showed the new message. |
| Android phone emulator (API 36) | Pass. The links show under Google sign-in; "Forgot your password?" handed `http://10.0.2.2:3000/reset` (the local server as the emulator sees it) to Chrome. Chrome stopped at its first-run screen on the freshly wiped emulator, so the page itself was checked on iOS. |

Not checked: the Google no-account message on Android, which needs a Google
account signed in on the emulator; it uses the same code as iOS.

## Create an account (#668) — December 19, 2026

The sign-in screen's "Create an account" opens a sign-up screen (email,
optional public username up to 50 characters, password, and links to the terms
of service and privacy policy) that posts to `POST /api/auth/register` and
signs the new account in straight away. An email that already has an account
shows a message with "Sign in instead" (back to sign-in, email filled in) and
the password-reset link. When Google sign-in finds no account, the app asks
before creating one for that Google address and only then sends
`createAccount: true` to `POST /api/auth/verify-token`. Tested against the
local web server with throwaway `@example.test` accounts.

| Check | Result |
| --- | --- |
| Android phone emulator (API 36), sign-up screen | Pass. Fields, username hint, agreement text and both links show; the header reads "Create an account". |
| Same, email already registered | Pass. The message and "Sign in instead" showed; it returned to sign-in with the email filled in. |
| Same, new account | Pass. The account was created with its public username and no Google id, the app opened on Brews, and Account showed the new email; signed out afterwards. |
| Web register page (`/register`), backend regression | Pass. A new account registered ("Registration successful"), then signed in and the account page greeted it by username. |
| Web login with the app-created account | Pass. The account made on Android signed in on the web. |
| Google sign-up, iPad Pro 13-inch (M5) (iPadOS 27.2) | Pass (tried by Larry). Google sign-in with an address that had no local account asked first; after Create, the app signed in. The account was stored with its Google id and picture, picture hidden, as the web's Google sign-up does. |
| Route errors unchanged | Pass. `verify-token` still answers 400 for another provider and 401 for a bad token, with or without `createAccount`; `register` still answers 400 for a taken email and for a missing password. |

Not checked: Google sign-up on Android, which needs a Google account signed
in on the emulator; it uses the same code as iOS. Cancel on the Google prompt
was not tried.

## Sign in with Apple (#659) — December 19, 2026

iOS shows "Continue with Apple" above Google sign-in. The app makes a random
nonce per attempt and gives Apple its SHA-256; `POST /api/auth/apple` checks
Apple's signature, issuer, audience, expiry and nonce, signs in the account
linked to that Apple ID (or links one with the same verified email), and asks
before creating a missing account, as Google sign-up does (#668). The server
trades Apple's one-time code for a refresh token and stores it encrypted in
`apple_accounts`, for revocation when the account is deleted (#669). The Google
button now uses Google's dark branding with the "G" mark, matching the Apple
button's height and corners. Tested on the iPad Pro 13-inch (M5) simulator
(iPadOS 27.2) against the local web server with the Sign in with Apple key and
token encryption key set locally.

| Check | Result |
| --- | --- |
| Local Apple credentials | Pass. Apple's token endpoint accepted the client secret (it answered `invalid_grant` for a made-up code, not `invalid_client`); the encryption key round-trips. |
| First sign-in, Share My Email (tried by Larry) | Pass. The server answered 404, the app asked to create an account, and after Create it answered 200 and opened Brews. The account has no password or Google link, its Apple link is stored, and the refresh token is stored encrypted. |
| Second sign-in (Larry) | Pass. Signed straight in by Apple ID with no prompt; no second account or link was created, and the stored token was refreshed. |
| Cancel on Apple's sheet (Larry) | Pass. Back on sign-in with no error. |
| Button layout | Pass. Apple (black) and Google (dark, "G" mark) buttons share height, corners and label size. |
| Web regression | Pass. Web sign-in reaches the account page; `verify-token` and `login` answer as before; the new route answers 400 for a bad body and 401 for a bad token. |

The simulator build needed the entitlement applied to the native project
(`expo prebuild`); a debug simulator build works without a signing
certificate. Hide My Email and private relay delivery were checked after
account deletion (#669); see that section. Not checked: linking an
existing account by email and the 409 and no-email answers, which server tests
cover; a physical iPhone.

## Delete account (#669) — December 19, 2026

A signed-in person starts deletion from Account → Delete account (Mobile),
account settings (web) or `/account-deletion` (web, the Google Play page). They
see what is lost (Premium time, a Stripe subscription that will be canceled,
chat credits, a Ko-fi membership to cancel themselves) and choose whether
public recipes are deleted (the default) or kept without their name. MeadTools
emails a one-time link (30 minutes, single use, cancelled by a password
change; only its hash is stored). Opening the link deletes nothing; its page
has a final "Delete my account" button. Deletion cancels Stripe first (and
stops if that fails), revokes Sign in with Apple, removes the account's data in
one transaction and leaves an anonymous stub row for billing records. Every
token for the account stops working at once. Tested against the local web
server.

| Check | Result |
| --- | --- |
| Deletion order against the database | Pass. Run in a rolled-back transaction on the seeded main account, twice: brews, recipes, stock, locations, equipment, devices, comments and chats were removed and the stub anonymized; with "keep", its 3 public recipes stayed. The account was unchanged afterwards. |
| Invalid link (web) | Pass. "This link is invalid or has expired." |
| Valid link opened (web) | Pass. The page showed the account's email and warnings; the database showed nothing deleted and the link unused. |
| Account settings dialog (web) | Pass. Premium end date, chat credits and the public-recipe choice showed; Cancel sent nothing. |
| `/account-deletion` signed in and signed out (web) | Pass. Signed in shows the delete section; signed out shows a sign-in link and the request form. No hydration error. |
| Full deletion, web, main local account (Larry) | Pass. The emailed link deleted the account: anonymized stub, 3 public recipes kept without a name and with activity emails off, brews and stock gone, manual Premium revoked, link used. |
| Kept recipe byline | Pass after a fix. The recipe page and its PDF show "by Anonymous"; the PDF had shown a bare "by". |
| Apple account deletion (Larry) | Pass. A link made in the local database deleted the Apple-linked account; its Apple link was removed and Apple accepted the token revocation (200). |
| Stripe, active subscription | Pass. Stripe test mode: the subscription (made with Stripe's test card and recorded through the app's `invoice.paid` handler) was canceled at Stripe, the local row says canceled, Premium was revoked and the paid invoice stayed on the stub. |
| Stripe, renewal already set to end | Pass. Canceled immediately instead of at period end. |
| Stripe, canceled remotely but the local row missed the webhook | Pass. Deletion went ahead. |
| Stripe refuses the cancel | Pass. Deletion stopped with "Couldn't cancel the Premium subscription"; the account, its subscription and its link were untouched, and a retry with Stripe working deleted the account and canceled the subscription. |

The Stripe cases ran the deletion code in a script with the mail login removed
from that process, so the "account deleted" email failed instead of being sent
(logged, as designed). After the Apple deletion, MeadTools no longer appears
under Sign in with Apple on Larry's other devices, so the revocation removed
it from the Apple ID. The iPad simulator still showed Apple's returning-user
sheet (no Share or Hide My Email choice), which looks like a stale simulator
cache; its Sign in with Apple settings screen would not load.
After Larry signed the simulator out of the Apple Account and back in, the
first-time sheet came back. Hide My Email (Larry): Pass. The server answered
404, the app asked to create an account, and the new account is stored with
the `privaterelay.appleid.com` address, no password or Google link, and an
encrypted Apple refresh token; Account shows the relay address.

The sending domain, meadtools.com, is registered with Apple's private email
relay and passes SPF (its record includes `spf.protection.outlook.com` through
GoDaddy's). Relay delivery (Larry): Pass. After Larry pointed the relay's
forwarding at a mailbox he can read, the deletion link requested in the app
arrived, in the spam folder. MeadTools email sent directly reaches inboxes, so
the likely causes are specific to this test: the link pointed at
`http://localhost:3000`, and forwarding through the relay leaves only SPF,
which then checks Apple's servers, because meadtools.com has no DKIM records
(`selector1`/`selector2`). Recheck from Preview, where links use the real
HTTPS site.

Mobile sign-out after deletion (Larry, iPad, Hide My Email account): Pass. The
account was deleted through a link while the app was on Brews, which then
showed the usual "Session expired" prompt (the app can't tell deletion from an
expired session there; Larry accepted this). Back on Account → Delete account,
the next request was refused and the app discarded the account's unsent
entries and signed out.
