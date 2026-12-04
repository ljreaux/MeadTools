import { z } from "zod";
export const bjcpRulesVersion = "2026.8";
export const bjcpGroupSchema = z.enum([
    "pome", "grape", "berry", "stone", "fruit", "spice", "vegetable", "malt", "hops", "experimental",
]);
export type BjcpGroup = z.infer<typeof bjcpGroupSchema>;
export const bjcpStyleCodeSchema = z.enum([
    "M1A", "M1B", "M1C", "M2A", "M2B", "M2C", "M2D", "M2E",
    "M3A", "M3B", "M3C", "M4A", "M4B", "M4C", "M4D", "M4E", "M4F",
]);
export type BjcpStyleCode = z.infer<typeof bjcpStyleCodeSchema>;
export const bjcpStyleSchema = z.object({
    code: bjcpStyleCodeSchema,
    name: z.string(),
    url: z.url(),
    requiredInformation: z.array(z.string()),
    optionalInformation: z.array(z.string()),
});
const names: Record<BjcpStyleCode, string> = {
    M1A: "Dry Mead", M1B: "Semi-Sweet Mead", M1C: "Sweet Mead",
    M2A: "Cyser", M2B: "Pyment", M2C: "Berry Mead", M2D: "Stone Fruit Mead", M2E: "Other Fruit Mead",
    M3A: "Metheglin", M3B: "Vegetable Mead", M3C: "Fruit and Spice Mead",
    M4A: "Braggot", M4B: "Bochet", M4C: "Polish Mead", M4D: "Wood-Aged Mead", M4E: "Barrel-Aged Mead", M4F: "Experimental Mead",
};
/** Reviewed paraphrases of each linked style's entry instructions, not full guideline text. */
export const bjcpStyles = Object.fromEntries(bjcpStyleCodeSchema.options.map(code => {
    const requiredInformation = code === "M4C"
        ? ["sweetness", "polish_variety", "special_ingredients"]
        : ["sweetness", "carbonation", "strength"];
    if (code.startsWith("M2"))
        requiredInformation.push("fruit");
    if (code.startsWith("M3"))
        requiredInformation.push("special_ingredients", "heat_if_spicy_hot");
    if (code === "M4B")
        requiredInformation.push("fruit_and_spices_if_used");
    if (code === "M4D")
        requiredInformation.push("base_style", "base_style_requirements", "wood_type");
    if (code === "M4E")
        requiredInformation.push("base_style", "base_style_requirements", "barrel_type", "prior_contents");
    if (code === "M4F")
        requiredInformation.push("experimental_nature");
    return [code, {
            code, name: names[code],
            url: `https://www.bjcp.org/style/2026/${code.slice(0, 2)}/${code}/${names[code].toLowerCase().replaceAll(" ", "-")}/`,
            requiredInformation,
            optionalInformation: ["honey_varieties", ...(code === "M4A" ? ["base_beer_style"] : []), ...(code === "M4B" ? ["base_style"] : [])],
        }];
})) as Record<BjcpStyleCode, z.infer<typeof bjcpStyleSchema>>;
