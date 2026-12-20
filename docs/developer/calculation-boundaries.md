# Calculation rules

All brewing math lives in `@meadtools/core`. The recipe builder, brew tracker, mobile app, standalone calculators, hosted chat and MCP tools call the same functions, so a result should match everywhere. If it doesn’t, the bug is usually in the inputs an app passes in, not in the math.

The recipe-building chapters in these docs (starting with [Calculating gravity](../../apps/web/content/recipe-building/calculating-gravity/index.mdx)) explain the formulas for users. This page covers the rules for the code.

## Where things are

| Module | Contents |
| --- | --- |
| `gravity.ts` | SG ↔ Brix, ABV, OG from a target ABV, refractometer correction, the 1/3 sugar break |
| `recipe.ts` | Ingredient sugar and volume, unit normalization |
| `derived.ts` | `calculateRecipeDerivedState`, which computes everything the builder shows from a recipe: OG, FG, ABV, Delle units, volumes, stabilizers and the nutrient basis |
| `nutrients.ts` | Target YAN, nutrient amounts per addition, yeast and Go-Ferm amounts |
| `loss.ts` | Transfer loss estimates, imported from `@meadtools/core/loss`. See [Transfer loss estimate](recipe-loss-estimate.md). |
| `blend.ts`, `temperature.ts`, `extra-calculators.ts` | The standalone calculators |

`POST /api/recipes/derived` wraps `calculateRecipeDerivedApiResponse` so clients can get the same result from the server.

## Units

Inside the calculations:

- Weights are kilograms and volumes are liters. Results are converted to the recipe’s display unit only at the end.
- The nutrient calculator works in liters or US gallons, whichever `volumeUnits` says.
- Additive conversions use grams and milliliters.
- SG and Brix are plain numbers.

## Rounding

Core returns full floating-point precision. Formatting for display is the app’s job. The exceptions, which are part of the contract:

- Target YAN is rounded to a whole ppm.
- Automatic yeast amount, Go-Ferm amount and Go-Ferm water are rounded to two decimal places.
- Nutrient volume and SG taken from recipe state are rounded to three decimal places.
- pH is rounded to one decimal place before looking up the sulfite ppm.

Inputs arrive as strings from forms and are parsed at the start of the calculation. Empty strings count as zero.

## Golden tests

`apps/web/lib/utils/__fixtures__/recipeDerivedFixtures.ts` holds three recipes (a traditional in gallons, a metric backsweetened recipe with nutrients and stabilizers, and an empty recipe) with their exact expected output. `calculateRecipeDerivedState.test.ts` checks the function and the API route against them.

The expected values are written out, not computed during the test, so they catch any change in output. When one fails:

1. Compare the old and new values.
2. If the change is a bug, fix it.
3. If it’s an intended correction, update the expected value and explain the change in the PR.

The empty recipe has some odd but intentional values (OG `1`, backsweetened FG `0`, Delle `-668.962`). Change them only on purpose, together with the UI that handles an empty recipe.

## Making a change

Write a failing test in `packages/core/test/` with a small recipe you can check by hand, fix the function, then run:

```sh
npm run test:core
npm test --workspace @meadtools/web
npm run test:recipe-builder
```

If the change affects what chat or MCP return, also run `npm run test:recipe-agent`.
