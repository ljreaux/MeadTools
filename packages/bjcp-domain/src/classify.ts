import { bjcpRulesVersion, bjcpStyles, type BjcpGroup, type BjcpStyleCode } from "./styles";
import { bjcpClassificationInputSchema, type BjcpCatalog, type BjcpClassificationResult, } from "./schemas";
import { findBjcpIngredient, isLactose } from "./ingredients";
/** Classify only supplied facts. Adapters resolve catalog IDs; the model never selects a code. */
export function classifyBjcpMead(raw: unknown, catalog: BjcpCatalog): BjcpClassificationResult {
    const facts = bjcpClassificationInputSchema.parse(raw);
    const questions: BjcpClassificationResult["questions"] = [];
    const missing: BjcpClassificationResult["missingDeclarations"] = [];
    const caveats: string[] = [];
    const reasons: BjcpClassificationResult["reasons"] = [];
    const required: BjcpClassificationResult["entry"]["requiredAdditionalInformation"] = [];
    const optional: typeof required = [];
    const candidates = new Set<BjcpStyleCode>();
    const ask = (path: string, code: string, question: string, choices: BjcpStyleCode[] = []) => {
        questions.push({ path, code, question });
        choices.forEach(x => candidates.add(x));
    };
    const requireInfo = (path: string, value: unknown, question: string) => {
        if (value === undefined || value === null || value === "")
            missing.push({ path, code: "MISSING_DECLARATION", question });
    };
    const declare = (field: string, value: string, ...sourcePaths: string[]) => required.push({ field, value, sourcePaths });
    if (facts.compositionComplete === false)
        ask("compositionComplete", "INCOMPLETE_COMPOSITION", "Which other flavor ingredients or special processes were used?");
    else if (facts.compositionComplete === null)
        caveats.push("This best fit is based on the described ingredients and processes; unlisted additions could change it.");
    const ingredients: {
        name: string;
        group: BjcpGroup;
        prominence: string;
        path: string;
    }[] = [];
    const byId = new Map(catalog.ingredients.map(x => [x.id, x]));
    facts.ingredients.forEach((input, i) => {
        const path = `ingredients.${i}`;
        if (input.kind === "custom") {
            const canonical = findBjcpIngredient(input.name, catalog);
            // Reviewed identities take precedence over model-supplied groups.
            if (canonical.some(x => x.status === "process"))
                ask(path, "PROCESS_DETAILS_REQUIRED", `Describe ${input.name} in the structured process fields rather than as an ordinary ingredient.`);
            else if (canonical.length === 1 && canonical[0].status === "reviewed" && canonical[0].group) {
                const row = canonical[0];
                ingredients.push({ name: row.label ?? input.name, group: row.group!, prominence: input.prominence, path });
                if (row.group !== input.group)
                    reasons.push({ code: "REVIEWED_INGREDIENT_GROUP", explanation: `The reviewed identity of ${row.label ?? "this addition"} determines its ingredient group.` });
            }
            else if (canonical.length)
                ask(path, "UNRESOLVED_CATALOG_CLASSIFICATION", `Clarify the part/preparation used for ${input.name}; its catalog identity is unresolved.`);
            else if (isLactose(input.name))
                ingredients.push({ name: "Lactose", group: "experimental", prominence: input.prominence, path });
            else if (input.group === null)
                ask(path, "UNKNOWN_INGREDIENT", `Which culinary group describes ${input.name}, and what part/preparation was used?`);
            else
                ingredients.push({ name: input.name, group: input.group, prominence: input.prominence, path });
            return;
        }
        const row = byId.get(input.bjcpIngredientId);
        if (!row) {
            ask(path, "UNKNOWN_CATALOG_ID", "This BJCP ingredient ID is unavailable. Choose a current catalog entry or describe the ingredient explicitly.");
        }
        else if (row.status === "process") {
            ask(path, "PROCESS_DETAILS_REQUIRED", `Describe the process and its sensory effect for ${row.label ?? "this catalog entry"} using the process fields, rather than treating it as a flavor ingredient.`);
        }
        else if (row.status !== "reviewed" || !row.group) {
            ask(path, "UNRESOLVED_CATALOG_CLASSIFICATION", `The classification of ${row.label ?? "this ingredient"} needs clarification; specify its culinary use and preparation.`);
        }
        else
            ingredients.push({ name: row.label ?? row.value ?? row.id, group: row.group, prominence: input.prominence, path });
    });
    // A neutral, imperceptible processing aid is not a flavor addition. Unknown
    // sensory prominence is relevant to bochet balance, not an excuse to omit fruit.
    const active = ingredients.filter(x => x.prominence !== "none" || x.group === "experimental" || x.group === "malt");
    if (active.some(x => x.prominence === "unknown" && x.group !== "experimental" && x.group !== "malt"))
        caveats.push("This best fit assumes the named flavor additions are perceptible; an imperceptible addition may change the category.");
    const has = (group: BjcpGroup) => active.some(x => x.group === group);
    const fruitGroups = (["pome", "grape", "berry", "stone", "fruit"] as const).filter(has);
    if (fruitGroups.length)
        reasons.push({ code: "FRUIT_GROUPS", explanation: `The added fruit belongs to ${fruitGroups.join(", ")}${fruitGroups.length > 1 ? " groups, so a single-fruit-family style does not apply" : " fruit"}.` });
    const shv = has("spice") || has("vegetable");
    let experimental = has("experimental");
    active.filter(x => x.group === "experimental").forEach(ingredient => {
        reasons.push({ code: "EXPERIMENTAL_INGREDIENT", explanation: `${ingredient.name} is classified as an experimental ingredient, directing this combination to M4F rather than a category determined only by its fruit or spice additions.` });
    });
    facts.otherProcesses.forEach((process, i) => {
        if (process.prominence === "none" || process.experimental === false)
            return;
        const documented = /\b(?:smoked honey|smoking|mixed[- ](?:culture|fermentation)|brettanomyces|lactobacillus)\b/i.test(process.description);
        if (process.experimental === true || documented) {
            experimental = true;
            reasons.push({ code: "EXPERIMENTAL_PROCESS", explanation: "The described experimental process supports M4F as the best fit." });
            if (process.prominence === "unknown")
                caveats.push("This best fit assumes the described experimental process has identifiable character; an imperceptible effect may change the category.");
        }
        else
            ask(`otherProcesses.${i}`, "PROCESS_CHARACTER_UNKNOWN", `Does ${process.description} produce a noticeable character outside the established styles?`, ["M4F"]);
    });
    const polishIntent = !!facts.polish && facts.polish.distinctiveCharacter !== false &&
        (facts.polish.intended || facts.polish.variety !== null || facts.polish.distinctiveCharacter === true);
    if (has("malt") && (fruitGroups.length > 0 || shv || polishIntent || (facts.caramelizedHoney?.used && facts.caramelizedHoney.prominence !== "none")))
        experimental = true;
    let polish = false;
    if (facts.polish && polishIntent) {
        const p = facts.polish;
        const parameters = {
            czworniak: { water: 3, age: 9, min: 9, max: 12 },
            trojniak: { water: 2, age: 12, min: 12, max: 15 },
            dwojniak: { water: 1, age: 24, min: 15, max: 18 },
            poltorak: { water: 0.5, age: 36, min: 15, max: 18 },
        };
        // Only resolve a ratio within explicitly supplied Polish intent.
        if (!p.variety && p.waterVolumesPerHoneyVolume !== null) {
            const match = (Object.keys(parameters) as (keyof typeof parameters)[])
                .find(key => Math.abs(parameters[key].water - p.waterVolumesPerHoneyVolume!) < 0.001);
            if (match) p.variety = match;
        }
        const spec = p.variety ? parameters[p.variety] : null;
        const possibleSpecifications = spec ? [spec] : Object.values(parameters);
        const matchesKnownSpecifications = possibleSpecifications.some(x =>
            (p.waterVolumesPerHoneyVolume === null || Math.abs(p.waterVolumesPerHoneyVolume - x.water) < 0.001) &&
            (p.ageMonths === null || p.ageMonths >= x.age) &&
            (facts.attributes.abvPercent === null || (facts.attributes.abvPercent >= x.min && facts.attributes.abvPercent <= x.max)));
        const violates = p.traditionalIngredients === false || has("vegetable") || !matchesKnownSpecifications ||
            (facts.attributes.carbonation !== null && facts.attributes.carbonation !== "still") ||
            (fruitGroups.length > 0 && p.fruitJuiceReplacesWaterPercent !== null && p.fruitJuiceReplacesWaterPercent < 30);
        if (violates) {
            experimental = true;
            // Report the facts received by the classifier, not assertions about
            // what the brewer actually said. This exposes extraction mistakes.
            if (p.traditionalIngredients === false)
                reasons.push({ code: "POLISH_NONTRADITIONAL_INGREDIENTS", explanation: "The supplied facts mark the ingredients as nontraditional for Polish mead." });
            if (has("vegetable"))
                reasons.push({ code: "POLISH_VEGETABLE_INGREDIENTS", explanation: `The supplied ingredient grouping includes vegetables (${active.filter(x => x.group === "vegetable").map(x => x.name).join(", ")}), outside the supported traditional Polish ingredients.` });
            if (!matchesKnownSpecifications) {
                const ratioConflict = p.waterVolumesPerHoneyVolume !== null && !possibleSpecifications.some(x => Math.abs(p.waterVolumesPerHoneyVolume! - x.water) < 0.001);
                const ageConflict = p.ageMonths !== null && !possibleSpecifications.some(x => p.ageMonths! >= x.age);
                const abvConflict = facts.attributes.abvPercent !== null && !possibleSpecifications.some(x => facts.attributes.abvPercent! >= x.min && facts.attributes.abvPercent! <= x.max);
                if (ratioConflict)
                    reasons.push({ code: "POLISH_WATER_RATIO", explanation: `The supplied water-to-honey ratio is ${p.waterVolumesPerHoneyVolume}:1; ${p.variety ?? "a Polish variety"} requires ${[...new Set(possibleSpecifications.map(x => `${x.water}:1`))].join(" or ")}.` });
                if (ageConflict)
                    reasons.push({ code: "POLISH_MATURATION", explanation: `The supplied maturation is ${p.ageMonths} months; ${p.variety ?? "any Polish variety"} requires at least ${Math.min(...possibleSpecifications.map(x => x.age))} months.` });
                if (abvConflict)
                    reasons.push({ code: "POLISH_ABV", explanation: `The supplied ABV is ${facts.attributes.abvPercent}%; the applicable Polish range is ${[...new Set(possibleSpecifications.map(x => `${x.min}–${x.max}%`))].join(" or ")}.` });
                if (!ratioConflict && !ageConflict && !abvConflict) {
                    const supplied = [p.waterVolumesPerHoneyVolume !== null ? `water-to-honey ratio ${p.waterVolumesPerHoneyVolume}:1` : null, p.ageMonths !== null ? `maturation ${p.ageMonths} months` : null, facts.attributes.abvPercent !== null ? `ABV ${facts.attributes.abvPercent}%` : null].filter(Boolean);
                    reasons.push({ code: "POLISH_SPECIFICATION_COMBINATION", explanation: `The supplied ${supplied.join(", ")} do not jointly fit any applicable Polish variety, even though the individual values can each fit different varieties.` });
                }
            }
            if (facts.attributes.carbonation !== null && facts.attributes.carbonation !== "still")
                reasons.push({ code: "POLISH_CARBONATION", explanation: `The supplied carbonation is ${facts.attributes.carbonation}; Polish mead specifies still carbonation.` });
            if (fruitGroups.length > 0 && p.fruitJuiceReplacesWaterPercent !== null && p.fruitJuiceReplacesWaterPercent < 30)
                reasons.push({ code: "POLISH_FRUIT_JUICE", explanation: `The supplied fruit-juice replacement is ${p.fruitJuiceReplacesWaterPercent}% of the water; traditional fruit Polish mead requires at least 30%.` });
            reasons.push({ code: "POLISH_PARAMETERS_OUTSIDE_STYLE", explanation: "The described Polish character uses ingredients or parameters outside M4C." });
        }
        else {
            // Distinctive mature character distinguishes this family from
            // ordinary fruit/spiced/traditional meads. Unreported technical
            // specifications qualify the fit rather than creating a checklist.
            if (p.distinctiveCharacter === null)
                ask("polish.distinctiveCharacter", "POLISH_FACTS_REQUIRED", "Does it have distinctive mature Polish mead character, beyond the recipe ratio?", ["M4C"]);
            if (!spec || p.waterVolumesPerHoneyVolume === null || p.ageMonths === null || p.traditionalIngredients === null ||
                facts.attributes.abvPercent === null || facts.attributes.carbonation === null ||
                (fruitGroups.length > 0 && p.fruitJuiceReplacesWaterPercent === null))
                caveats.push("This Polish best fit assumes traditional ingredients and compliance with the variety's honey-to-water ratio, maturation, strength and still-carbonation specifications; fruit juice must replace at least 30% of the water when fruit is used. Unreported specifications remain unverified.");
            reasons.push({ code: "POLISH_CHARACTER", explanation: p.distinctiveCharacter === true ? "The stated distinctive mature Polish character supports the Polish mead family." : "Polish intent is stated, but distinctive mature character still needs confirmation." });
            polish = true;
        }
    }
    if (has("hops") && !has("malt") && !polish)
        experimental = true;
    let base: BjcpStyleCode | null = null;
    if (experimental)
        base = "M4F";
    else if (polish)
        base = "M4C";
    else if (has("malt"))
        base = "M4A";
    else if (facts.caramelizedHoney?.used && facts.caramelizedHoney.prominence !== "none") {
        if (facts.caramelizedHoney.prominence === "unknown")
            ask("caramelizedHoney.prominence", "BOCHET_CHARACTER_UNKNOWN", "Is caramelized honey character detectable in the finished mead?", ["M4B", "M4F"]);
        const additions = active.filter(x => x.group !== "hops");
        if (additions.some(x => x.prominence === "unknown"))
            ask("ingredients", "BOCHET_ADDITION_BALANCE_UNKNOWN", "Are the fruit and spice additions only background notes supporting the caramelized honey?", ["M4B", "M4F"]);
        base = additions.some(x => x.group === "vegetable" || x.prominence === "noticeable" || x.prominence === "dominant") ? "M4F" : "M4B";
    }
    else if (fruitGroups.length && shv) {
        base = "M3C";
        reasons.push({ code: "FRUIT_AND_SPICE", explanation: "The combination of fruit with spice or vegetable additions selects M3C, rather than a fruit-only category." });
    }
    else if (has("vegetable"))
        base = "M3B";
    else if (has("spice"))
        base = "M3A";
    else if (fruitGroups.length) {
        base = fruitGroups.length > 1 ? "M2E" : ({ pome: "M2A", grape: "M2B", berry: "M2C", stone: "M2D", fruit: "M2E" } as const)[fruitGroups[0]];
    }
    else if (facts.attributes.sweetness) {
        base = ({ dry: "M1A", semi_sweet: "M1B", sweet: "M1C" } as const)[facts.attributes.sweetness];
    }
    else
        ask("attributes.sweetness", "TRADITIONAL_SWEETNESS_REQUIRED", "Does the finished mead taste dry, semi-sweet, or sweet?", ["M1A", "M1B", "M1C"]);
    let style: BjcpStyleCode | null = base;
    if (facts.aging) {
        const aging = facts.aging;
        if (aging.woodCharacter === "unknown" || aging.priorContentsCharacter === "unknown")
            ask("aging", "AGING_CHARACTER_UNKNOWN", "How noticeable are the wood and prior barrel contents in the finished mead?", ["M4D", "M4E"]);
        const wood = ["noticeable", "dominant"].includes(aging.woodCharacter);
        const contents = ["noticeable", "dominant"].includes(aging.priorContentsCharacter);
        if (base !== "M4F" && base !== null) {
            if (wood && contents)
                style = "M4E";
            else if (wood)
                style = "M4D";
            else if (contents) {
                style = "M4F";
                caveats.push("Prior barrel contents are noticeable without qualifying wood character; M4E requires both.");
            }
        }
        if (aging.woodCharacter === "dominant" || aging.priorContentsCharacter === "dominant")
            caveats.push("Dominant aging character may be out of balance; review the linked style's sensory expectations.");
        if (style === "M4D") {
            requireInfo("aging.woodType", aging.woodType, "Specify the wood type.");
            if (aging.woodType)
                declare("wood_type", aging.woodType, "aging.woodType");
        }
        if (style === "M4E") {
            requireInfo("aging.barrelType", aging.barrelType, "Specify the type of barrel or previously used wood product.");
            requireInfo("aging.priorContents", aging.priorContents, "Specify the prior barrel contents.");
            if (aging.barrelType)
                declare("barrel_type", aging.barrelType, "aging.barrelType");
            if (aging.priorContents)
                declare("prior_contents", aging.priorContents, "aging.priorContents");
        }
        if ((style === "M4D" || style === "M4E") && base)
            declare("base_style", `${base} ${bjcpStyles[base].name}`, "ingredients", "attributes.sweetness", "caramelizedHoney", "polish");
    }
    requireInfo("attributes.sweetness", facts.attributes.sweetness, "Declare perceived sweetness.");
    if (style !== "M4C") {
        requireInfo("attributes.carbonation", facts.attributes.carbonation, "Declare carbonation.");
        requireInfo("attributes.strength", facts.attributes.strength, "Declare strength independently from the style.");
    }
    if (base === "M4C") {
        requireInfo("polish.variety", facts.polish?.variety, "Declare the Polish variety.");
        if (facts.polish?.variety)
            declare("polish_variety", facts.polish.variety, "polish.variety");
    }
    // Required base-style declarations survive an aging wrapper.
    if (base && (base.startsWith("M2") || base.startsWith("M3") || base === "M4B" || base === "M4C")) {
        active.forEach(x => declare("special_ingredient", x.name, x.path));
    }
    if (style === "M4F") {
        requireInfo("experimentalDescription", facts.experimentalDescription, "Explain the experimental ingredients or process sufficiently to justify M4F.");
        if (facts.experimentalDescription)
            declare("experimental_nature", facts.experimentalDescription, "experimentalDescription");
    }
    if (facts.heat && facts.heat !== "none" && (base?.startsWith("M3") || style === "M4F"))
        declare("heat", facts.heat, "heat");
    if (facts.honeyVarieties.length)
        optional.push({ field: "honey_varieties", value: facts.honeyVarieties.join(", "), sourcePaths: ["honeyVarieties"] });
    if (!facts.allergens.complete)
        caveats.push("Allergen information is incomplete; missing declarations do not establish allergen-free status.");
    if (facts.attributes.abvPercent !== null && facts.attributes.strength) {
        const abv = facts.attributes.abvPercent;
        const strength = facts.attributes.strength;
        if ((strength === "hydromel" && abv > 7.5) || (strength === "standard" && (abv < 7.5 || abv > 14)) || (strength === "sack" && abv < 14))
            caveats.push("Declared strength and measured ABV differ from the usual guideline range; verify the strength declaration.");
    }
    const recommendation = questions.length || !style ? null : bjcpStyles[style];
    if (style) {
        reasons.push({ code: "STYLE_RULE", explanation: `The supplied ingredients and process character ${questions.length ? "may fit" : "fit"} ${style} ${bjcpStyles[style].name}.` });
        if (questions.length)
            candidates.add(style);
    }
    const alternatives = [...candidates].map(code => bjcpStyles[code]);
    return {
        contractVersion: 1, edition: "2026", rulesVersion: bjcpRulesVersion, catalogVersion: catalog.catalogVersion,
        status: recommendation ? "classified" : "needs_clarification", recommendation,
        baseStyle: base && !questions.length ? bjcpStyles[base] : null, alternatives,
        reasons, sources: [...new Set([recommendation?.url, ...alternatives.map(x => x.url), base ? bjcpStyles[base].url : undefined].filter((x): x is string => !!x))],
        questions, missingDeclarations: missing, caveats,
        entry: { attributes: facts.attributes, requiredAdditionalInformation: required, optionalInformation: optional, allergenInformation: facts.allergens },
    };
}
