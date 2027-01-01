import { localizeDecimalText } from "@/tools/calculator-input";

/**
 * Recipe amounts arrive as recipe text, such as "0.1171875 gal" or
 * "Alt: 36.1342 lb", always with a decimal point. For display, numbers with
 * more than `digits` decimals are rounded (trailing zeros dropped) and the
 * point becomes the language's own separator; everything else is kept.
 */
export function roundAmountText(text: string, language: string, digits = 3) {
  return text.replace(/\d+\.\d+/g, (match) => {
    const [, decimals = ""] = match.split(".");
    return localizeDecimalText(
      language,
      decimals.length <= digits
        ? match
        : String(Number(Number(match).toFixed(digits)))
    );
  });
}
