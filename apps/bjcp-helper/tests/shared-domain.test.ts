import { expect, test } from "vitest";
import {
  bjcpGroupSchema,
  bjcpStyles,
  classifyBjcpMead,
  type BjcpGroup
} from "@meadtools/bjcp-domain";
import { classifyMead, initialMead } from "../src/lib/mead2026/classify";
import { styles, styleLink, type StyleCode } from "../src/lib/mead2026/styles";

test("all 2026 helper styles keep shared names and official URLs", () => {
  expect(Object.keys(styles).sort()).toEqual(Object.keys(bjcpStyles).sort());
  for (const code of Object.keys(styles) as StyleCode[]) {
    expect(styles[code].name).toBe(bjcpStyles[code].name);
    expect(styleLink(code)).toBe(bjcpStyles[code].url);
  }
});

// The form and `classifyBjcpMead` (the API, chat and MCP) share their rules.
// This keeps the way each one feeds those rules in step.
test("the form and the API suggest the same style", () => {
  const catalog = {
    contractVersion: 1 as const,
    edition: "2026" as const,
    catalogVersion: "test",
    ingredients: []
  };
  const groups = bjcpGroupSchema.options;
  const additions: BjcpGroup[][] = [
    [],
    ...groups.map((group) => [group]),
    ...groups.flatMap((a, i) => groups.slice(i + 1).map((b) => [a, b]))
  ];
  for (const character of ["regular", "bochet", "polish"] as const)
    for (const aging of ["none", "background", "wood", "barrel"] as const)
      for (const added of additions)
        for (const spirit of [false, true]) {
          const ingredients = added.map((group) => ({ name: `Some ${group}`, group }));
          if (spirit) ingredients.push({ name: "Brandy", group: "experimental" });
          const form = classifyMead({
            ...initialMead, ingredients, character, aging,
            polishVariety: character === "polish" ? "Czwórniak" : ""
          });
          const api = classifyBjcpMead(
            {
              contractVersion: 1,
              edition: "2026",
              compositionComplete: true,
              ingredients: ingredients.map((ingredient) => ({
                kind: "custom",
                ...ingredient,
                prominence: character === "bochet" ? "background" : "noticeable"
              })),
              attributes: { sweetness: "dry", carbonation: "still", strength: "standard" },
              caramelizedHoney: { used: character === "bochet", prominence: "noticeable" },
              aging: {
                woodCharacter: aging === "none" ? "none" : aging === "background" ? "background" : "noticeable",
                priorContentsCharacter: aging === "barrel" ? "noticeable" : "none"
              },
              ...(character === "polish" && {
                polish: { intended: true, variety: "czworniak", distinctiveCharacter: true }
              })
            },
            catalog
          );
          expect(
            [api.recommendation?.code, api.baseStyle?.code],
            JSON.stringify({ character, aging, added, spirit })
          ).toEqual([form.code, form.base]);
        }
});
