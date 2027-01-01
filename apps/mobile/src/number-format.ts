/**
 * Rounds `value` to `digits` decimal places, halves away from zero, using its
 * shortest decimal form so that 1.005 rounds to 1.01 as it does on the web.
 */
export function roundHalfExpand(value: number, digits: number): number {
  if (!Number.isFinite(value) || value === 0) return value;
  const shift = (number: number, places: number) => {
    const [mantissa, exponent = "0"] = String(number).split("e");
    return Number(`${mantissa}e${Number(exponent) + places}`);
  };
  const rounded = shift(Math.round(shift(Math.abs(value), digits)), -digits);
  return value < 0 ? -rounded : rounded;
}

type NumberFormat = {
  format(value: number | bigint): string;
  formatToParts(value: number | bigint): Intl.NumberFormatPart[];
  resolvedOptions(): Intl.ResolvedNumberFormatOptions;
};

/**
 * `new Intl.NumberFormat`, but halves round away from zero on every platform.
 * Hermes on iOS formats with NSNumberFormatter, which rounds halves to even,
 * so 2.25 with one decimal showed as 2.2 on iOS and 2.3 on Android and web.
 */
export function numberFormat(locales?: string | string[], options?: Intl.NumberFormatOptions): NumberFormat {
  const formatter = new Intl.NumberFormat(locales, options);
  const resolved = formatter.resolvedOptions();
  if (resolved.maximumSignificantDigits !== undefined || resolved.maximumFractionDigits === undefined) {
    return formatter;
  }
  // Percentages are formatted from the value times 100.
  const digits = resolved.maximumFractionDigits + (resolved.style === "percent" ? 2 : 0);
  const round = (value: number | bigint) => (typeof value === "number" ? roundHalfExpand(value, digits) : value);
  return {
    format: (value: number | bigint) => formatter.format(round(value)),
    formatToParts: (value: number | bigint) => formatter.formatToParts(round(value)),
    resolvedOptions: () => formatter.resolvedOptions()
  };
}
