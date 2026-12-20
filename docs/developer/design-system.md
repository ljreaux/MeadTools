# Design tokens

Web and mobile share visual values, not components. `@meadtools/design-tokens` holds the colors, spacing, radii and type for both. Each app builds its own components with its own UI toolkit: shadcn and Tailwind on web, React Native on mobile.

## What’s in the package

- `src/tokens.ts`: the typed token object with brand and semantic colors for light and dark, spacing and radius scales, font families, sizes and weights.
- `tokens.css`: CSS custom properties generated from that object. Web imports it at the top of `apps/web/app/globals.css` (`@import "@meadtools/design-tokens/css"`) and Tailwind’s shadcn variables point at it.
- Mobile imports the typed values directly, for example `colorThemes`, `spacing` and `radii`.

Colors are stored as HSL channels, matching what the web app already used. Mobile turns them into color strings.

## Changing a token

1. Edit `packages/design-tokens/src/tokens.ts`.
2. Run `npm run generate --workspace @meadtools/design-tokens` to rebuild `tokens.css`. Don’t edit the CSS by hand.
3. Run `npm run test:design-tokens`. The tests fail if the CSS and the typed values disagree.
4. Check both light and dark mode on web and mobile.

## What doesn’t belong here

Components, Next.js or React Native imports, and images. If web and mobile need the same behavior, share the logic in a domain package and build each UI separately.

Web’s alternate visual designs (Hive, Neon and so on) are layered on top of these tokens. See [Design themes](design-themes.md).
