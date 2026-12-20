# Transfer loss estimate

A recipe can estimate how much volume is lost when racking off primary (lees, fruit) and, separately, between secondary and bottling. Both are optional planning numbers stored in the recipe’s `lossAdjustment` field. Recipes without it behave as if loss were off. Once a brew has a measured volume, that measurement always takes priority.

The functions are in `packages/core/src/loss.ts`, imported from `@meadtools/core/loss`.

## Primary transfer loss

```
post-transfer volume = primary volume × (1 − loss% / 100)
```

The loss applies to the primary volume before secondary additions. It doesn’t change OG, FG or ABV on its own, since the lost liquid is the same mead. It matters when secondary additions are blended into a smaller volume: the backsweetened FG and the diluted ABV both shift. Nutrients are still calculated on the full primary volume.

The automatic estimate (`estimatePrimaryLossPercentage`) is:

```
round(5 + 60 × solid primary volume / total primary volume)
```

The 5% covers lees and handling. Solids are ingredients in the `fruit`, `dried fruit` and `vegetable` categories. An ingredient with “juice” in its name counts as a liquid even if it’s in the `fruit` category. With no primary volume, there’s no estimate.

The coefficients are rough. They came from a small set of brew records in which fruit batches lost a median of about 32% and fruit-free batches about 5%, but none of those records had a measured starting volume. Revisit them if better data becomes available.

## Modes

- **Estimated** recalculates whenever ingredients change.
- **Manual** keeps the user’s percentage (0 to just under 100) as ingredients change.

Reopening a recipe shows the saved percentage. Switching back to estimated recalculates.

## Secondary and bottling loss

A separate manual percentage, off by default, applies after secondary additions:

```
estimated bottling volume = volume before bottling × (1 − secondary loss% / 100)
```

It only affects the estimated yield. The “use suggestion” button fills in `round(5 + 60 × solid secondary volume / volume before bottling)` (`estimateSecondaryLossPercentage`). After that, the value stays manual.

## In the brew tracker

A new brew copies the recipe, including `lossAdjustment`, into its snapshot.

- **Record secondary volume** is prefilled with the estimated post-transfer volume and labeled as an estimate. Once saved, it’s a measurement, and the loss is never subtracted from it again.
- With secondary loss on, the packaging form is prefilled with the estimated bottling volume when there’s no measured volume. With a measured volume recorded after all secondary additions, the bottling form starts from that volume minus the secondary loss. A measurement recorded before secondary additions is used unchanged, with the recipe estimate offered as an alternative.
- The packaged volume the user saves is recorded as a volume entry. Reopening packaging shows that saved value instead of applying loss again.

## In the recipe PDF

With primary loss on, the primary ingredient table ends with primary volume, estimated loss and post-transfer volume. With secondary loss on, the same appears after the secondary ingredients. Both include a short note that the brew tracker records the actual volume.

Run `npm run test:core` after changing the formulas.
