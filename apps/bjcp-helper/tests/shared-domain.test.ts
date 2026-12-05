import { expect, test } from "vitest";
import { bjcpStyles } from "@meadtools/bjcp-domain";
import { styles, styleLink, type StyleCode } from "../src/lib/mead2026/styles";

test("all 2026 helper styles keep shared names and official URLs", () => {
  expect(Object.keys(styles).sort()).toEqual(Object.keys(bjcpStyles).sort());
  for (const code of Object.keys(styles) as StyleCode[]) {
    expect(styles[code].name).toBe(bjcpStyles[code].name);
    expect(styleLink(code)).toBe(bjcpStyles[code].url);
  }
});
