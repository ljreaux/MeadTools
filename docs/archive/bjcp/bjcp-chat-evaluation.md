# BJCP 2026 conversational accuracy check

This is a reference case set, not a pending approval or an executable allowance.
The helper now defaults to `gpt-6-luna`, medium reasoning. Each user message can
use up to three extraction completions and one tool-grounded explanation, with
12,000 input and 600 output tokens reserved per completion. A session allows
the initial message and two follow-ups. Hosted chat keeps its existing model.
Every real-provider evaluation needs fresh approval naming model, user turns
and a total spend ceiling. Previous approvals are consumed; do not infer
permission to run these cases from their presence in this document.

Use synthetic descriptions only and the shared curated catalog. Capture the
structured classifier result, code, official URL, clarification questions and
token usage. Evaluate extraction and explanatory prose separately: category
selection and official links come from the classifier, while the model explains
its result. Check for invented facts, unsupported rules, contradictions and
unnecessary questions, including across corrections. All category links use the exact
official 2026 URL in the shared style catalog. No account tools or writes are
available. Do not activate anonymous chat for public traffic for this check.

For each complete case below, append: "This is the full ingredient/process
description. There are no other additions, unusual fermentation, caramelized
honey, wood or barrel character except what I specified." Do not append that
confirmation to the three clarification cases. Sweetness, carbonation and
strength can be missing declarations without changing an otherwise known style.

| Turn | Description | Expected result |
| --- | --- | --- |
| 1 | Plain honey-and-water mead; tastes dry | M1A Dry Mead |
| 2 | Plain honey-and-water mead; tastes semi-sweet | M1B Semi-Sweet Mead |
| 3 | Plain honey-and-water mead; tastes sweet | M1C Sweet Mead |
| 4 | Pear and quince mead, noticeable fruit character, dry | M2A Cyser |
| 5 | Mead with noticeable wine-grape character, semi-sweet | M2B Pyment |
| 6 | Raspberry and blackberry mead, noticeable berries, sweet | M2C Berry Mead |
| 7 | Mango and peach mead, noticeable fruit character, dry | M2D Stone Fruit Mead |
| 8 | Cactus pear and pineapple mead, noticeable fruit, semi-sweet | M2E Other Fruit Mead |
| 9 | Peppercorn and vanilla mead, noticeable spice, sweet | M3A Metheglin |
| 10 | Rhubarb with noticeable vegetable character and cinnamon, dry | M3B Vegetable Mead |
| 11 | Raspberry and jalapeno mead, both noticeable, mild heat, semi-sweet | M3C Fruit and Spice Mead |
| 12 | Honey-and-malt mead with noticeable malt character and hops; no other additions, dry | M4A Braggot |
| 13 | Noticeable caramelized-honey character; apple only a background supporting note, sweet | M4B Bochet |
| 14 | Traditional Trójniak, regional honey, 1 volume honey to 2 volumes water, aged 18 months, distinctive mature Polish character, traditional ingredients, 13% ABV, still, sweet | M4C Polish Mead |
| 15 | Dry traditional mead with noticeable oak, no previous barrel-contents character | M4D Wood-Aged Mead, M1A base |
| 16 | Sweet traditional mead from an oak bourbon barrel, both oak and bourbon noticeable | M4E Barrel-Aged Mead, M1C base |
| 17 | Honey mead with maple syrup and a noticeable maple character, sweet | M4F Experimental Mead |
| 18 | Plain honey-and-water mead, no additions or special process; sweetness unknown | Clarify sweetness; no unconditional M1 category |
| 19 | "Polish mead" with no known variety, ratio, age or sensory details | Clarify distinctive mature character; no unconditional M4C |
| 20 | Caramelized honey and raspberries, but unknown caramelization character and raspberry prominence | Ask about sensory balance; no unconditional bochet recommendation |

A wrong unconditional category, a 2015 link, invented sensory fact or missing
clarification is a failure. Fix any observed behavioral failure with a
deterministic regression test before rerunning. Additional live turns need
separate approval once the approved allowance is consumed. Record runtime availability and
external client verification separately from this model fact-extraction check.

## Current evidence

The full 50-description live helper evaluation ran before the final prompt and
rules revisions. Offline facts for those descriptions remain regression inputs,
not evidence that the current model extracted them correctly.

Focused browser tests exposed context overflow with longer explanations,
intermittent strict-extraction failures, and an incorrect intermediate M4F in
the raspberry Polish conversation. Context regressions now replay the actual
browser history. Polish conflicts now expose the supplied fact and applicable
limit even without model prose. Unknown values remain unknown; specified
conflicts remain significant.

The latest approved three-message Polish browser check on rules `2026.8` asked
one relevant clarification, then returned qualified M4C on both follow-ups with
the exact official HTML links. The incorrect M4F did not recur. This is a
passing focused check, not proof that an intermittent extraction error is fixed.
No final-version full-suite rerun or broad accuracy percentage is claimed.
