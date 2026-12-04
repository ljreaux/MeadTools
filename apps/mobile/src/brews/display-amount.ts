/**
 * Recipe amounts arrive as recipe text, such as "0.1171875 gal" or
 * "Alt: 36.1342 lb". For display, numbers with more than `digits` decimals
 * are rounded (trailing zeros dropped); everything else is kept as written.
 */
export function roundAmountText(text: string, digits = 3) {
  return text.replace(/\d+\.\d+/g, (match) => {
    const [, decimals = ""] = match.split(".");
    if (decimals.length <= digits) return match;
    return String(Number(Number(match).toFixed(digits)));
  });
}
