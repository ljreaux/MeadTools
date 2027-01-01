# Brew QR codes

Premium members can download a QR code for a brew to print on bottle labels. The code is a permanent link to `/brews/<brew-id>`. Scanning it opens the public brew page if the brew is public, or the owner’s private page after sign-in if it isn’t.

## Generating a code

- **Web:** **QR code** beside **Share brew** downloads a black-on-white SVG.
- **Mobile:** `apps/mobile/src/app/(app)/brew-qr.tsx` shares the same image. `scan-brew.tsx` is the in-app scanner. With the app installed, a code scanned with the phone's own camera opens the brew in the app ([Mobile app links](mobile-app-links.md)).

Both use `generateOwnedBrewQr` from `packages/brew-domain/src/qr.ts`, which encodes the code locally with `uqr`. The caller passes in the base URL and two checks, `ownsBrew` and `premiumEnabled`:

- On web, `apps/web/lib/brews/generateBrewQr.ts` checks ownership in the database and Premium with `getPremiumAccessStatus`. It runs again on each download.
- On mobile, ownership is checked by fetching the brew through the API and Premium is checked through the API as well.

Generating a code never changes the brew’s sharing settings.

## The encoded URL

`<NEXT_PUBLIC_BASE_URL>/brews/<brew-id>`, falling back to `https://meadtools.com`. It never uses the request host, so a code generated on a preview deployment still points at production as long as `NEXT_PUBLIC_BASE_URL` is set to the production origin there. Printed labels last for years, so this matters. The URL carries no recipe ID, credentials or expiring signature.

## Resolving a scan

`apps/web/app/[locale]/brews/[brew_id]/page.tsx` calls `resolveBrewQrDestination` (`apps/web/lib/brews/qrDestination.ts`):

- If the brew is public **and** its linked recipe is public, it redirects temporarily to the public brew page.
- Otherwise it sends the request to the normal account brew page. A signed-out visitor goes to `/login?next=…` and comes back after signing in, with either password or Google sign-in.
- Someone else’s private brew, or a deleted one, shows the usual “brew unavailable” state.

The resolver runs on every request and never caches or permanently redirects, because visibility can change after the label is printed. The public page checks visibility again too.

## After Premium ends

Premium is needed to make a code, not to use one. Printed codes keep working after a membership lapses, following the brew’s current visibility. Premium never grants access to someone else’s private brew.

## Tests

The domain tests render the SVG at 354 px (30 mm at 300 dpi), 512 px and 1024 px and decode it with `jsQR`. Resolver tests cover a public brew that becomes private, a private recipe, an unlinked recipe and a deleted brew. Run `npm run test:brew-domain` and `npm test --workspace @meadtools/web`.

When checking a change by hand, cover a public visitor, the signed-in owner, the signed-out owner returning through each sign-in method, another account and an expired membership.
