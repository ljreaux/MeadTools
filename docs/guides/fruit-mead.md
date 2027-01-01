# Make a fruit mead and backsweeten it

This walkthrough follows a five-gallon blackberry melomel. The fruit ferments in primary, the mead ferments dry, and then you stabilize it and add honey to finish semi-sweet. This is how most fruit meads are made, and it’s where most first-time problems happen: fruit throwing off the volume, and bottles that start fermenting again after honey is added.

**The batch:** 5 US gallons (19 L) · 10 lb frozen blackberries in primary · OG 1.110 · Lalvin 71B · ferments dry, then backsweetened to 1.015 · about 14.5% ABV.

## Build the recipe around the fruit

In the [recipe builder](https://meadtools.com/), choose pounds and gallons under **Units**.

1. Open **Initial Details**, enter `1.110` for OG and `5` for volume, and choose **Submit** (**Apply** in the mobile app). You now have honey and water only.
2. Choose **Add new Ingredient**, search for **Blackberry** and enter `10` lb. The catalog fills in the sugar content. Leave **Secondary Addition?** unchecked, because this fruit goes in at the start.
3. The fruit added sugar and volume, so OG is now above 1.110. Choose **Set Primary Targets**, enter `1.110` and keep the volume. Keep **Using current ratios** and choose **Submit**. The builder reduces the honey and water so the fruit stays at 10 lb. You end up with about **13.9 lb of honey**.

Fruit soaks up mead and leaves it behind when you rack. Turn on **Primary transfer loss** and choose **Use estimate** to see roughly how much you’ll have after you remove the fruit. It’s only an estimate. Later you’ll record what you actually measured.

## Plan the backsweetening now

Deciding on sweetness in the recipe lets MeadTools plan the honey and the stabilizers together.

1. Add a second **Honey** row and check **Secondary Addition?** on it.
2. In **Results**, set **Backsweetened FG** to `1.015` and choose **Submit**. The builder sizes that honey row to about **2.7 lb**. For reference, 1.005–1.010 tastes off-dry and 1.020 or higher tastes sweet.
3. Open **Stabilizers** and check **Are you adding Stabilizers?** Choose potassium metabisulfite. If you have a pH meter, check **Are you taking a pH Reading?** and enter your reading, since it changes the sulfite amount.

Then set up the **Nutrient Calculator** as in [the first mead walkthrough](first-mead.md#plan-yeast-and-nutrients). The calculator assumes the fruit adds some nitrogen, so the Fermaid O total is lower than it would be for honey alone. Save the recipe and create the brew.

## Primary with fruit

On brew day, put the thawed berries in a mesh bag, add the honey and water and take a reading. Choose **Log OG**, **Log Go-Ferm** and **Log yeast** as in [your first mead](first-mead.md#brew-day).

Under **Primary ingredients**, choose **Log** next to the blackberries and honey to record what you actually used. If you only had 9 lb of berries, log 9 lb. The remaining nutrient additions are recalculated from what you logged.

Fruit floats and forms a cap. Push it down at least once a day for the first week. Log nutrient additions and readings as usual.

## Rack off the fruit

When the gravity holds steady (around 0.996 in this example), choose **Log FG**. Lift out the fruit bag, let it drain without squeezing hard, and rack into a clean carboy.

Measure what you actually have, then choose **Record secondary volume**. With fruit, you’ll often lose half a gallon or more, so you might enter 4.4 gal rather than 5. Stabilizer amounts are based on this number, so measure it. Then choose **Move to Secondary**.

## Stabilize, then backsweeten

Honey added to a mead with live yeast will start fermenting again. In a bottle, that can build enough pressure to burst the glass. Stabilizers prevent that, so the order matters: **stabilize first, then add honey.** Let the mead clear for a few weeks before stabilizing so less yeast is left.

1. In **Secondary**, choose **Log stabilizers**. MeadTools calculates sorbate and sulfite from your recorded volume and the measured ABV. Enter the amounts you actually added. If they differ from the calculation, it warns you before saving.
2. Wait at least 24 hours.
3. **Optional bench trial:** Before adding all the honey, take four small samples and add different amounts of a honey-water mix. [Bench Trials](https://meadtools.com/extra-calcs/bench-trials) scales the sample you prefer up to the full batch. Your target may end up sweeter or drier than 1.015.
4. Dissolve the honey in a little warm mead and stir it in. Choose **Log secondary ingredient** next to the honey row and enter the amount you actually added.
5. Choose **Record volume** with the new volume. If the honey increased the volume enough to dilute the stabilizers, **Additional stabilizers may be needed** appears with the extra amount. Add it and choose **Log supplemental stabilizers**.
6. Take a gravity reading and log it so the batch has its finished gravity.

If you log honey before stabilizers, MeadTools asks you to confirm. That’s a reminder of the order, not an error.

## Age and bottle

Choose **Move to Bulk Age**. Fruit meads usually need at least two to three months to clear and develop. Add a tasting every few weeks. Before you bottle, take one more reading. If the gravity has dropped since you backsweetened, fermentation has started again. Wait and recheck before bottling.

When it’s clear and steady, [bottle it](packaging.md).

## Related

- [Secondary ingredients and dilution](../../apps/web/content/recipe-building/secondary-ingredients/index.mdx) explains how backsweetening changes the FG and ABV.
- [The stabilizer calculation](../../apps/web/content/recipe-building/calculating-stabilizers/index.mdx) explains the sorbate and sulfite amounts.
- [Resize or retarget a recipe](scaling.md) covers **Set Primary Targets** and ratios in more depth.
