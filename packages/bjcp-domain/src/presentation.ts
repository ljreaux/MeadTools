import type { BjcpClassificationResult } from "./schemas";

// Ingredient/process names may contain arbitrary user text. Only style metadata
// can introduce links into the shared response.
const plain = (value: string) => value.replace(/https?:\/\/\S+/gi, "URL omitted")
    .replace(/[\\`*_{}\[\]()<>#!|~]/g, "\\$&");

export function presentBjcpClassification(result: BjcpClassificationResult): { answer: string; questions: string[] } {
    const questions = result.questions.map(x => plain(x.question));
    const link = (style: NonNullable<BjcpClassificationResult["recommendation"]>) => `[${style.code} ${style.name}](${style.url})`;
    if (result.recommendation) {
        const caveats = result.caveats.filter(x => !x.startsWith("Allergen information"));
        const conflicts = result.reasons.filter(x => x.code.startsWith("POLISH_") && !["POLISH_CHARACTER", "POLISH_PARAMETERS_OUTSIDE_STYLE"].includes(x.code));
        return { answer: [`Best fit: ${link(result.recommendation)} (BJCP 2026).`, ...conflicts.map(x => plain(x.explanation)), ...caveats.map(plain)].join(" "), questions };
    }
    const alternatives = result.alternatives.length ? `Possible categories: ${result.alternatives.map(link).join(", ")}.` : "";
    const focused = result.questions.some(x => x.code === "POLISH_FACTS_REQUIRED") ? questions.slice(0, 2) : questions;
    return { answer: [...focused, alternatives].filter(Boolean).join(" "), questions: focused };
}
