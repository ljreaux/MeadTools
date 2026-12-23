import assert from "node:assert/strict";
import test from "node:test";
import { applyBjcpAging, classifyBjcpMead, isDistilledSpirit } from "../src/index";

const catalog = { contractVersion: 1 as const, edition: "2026" as const, catalogVersion: "test", ingredients: [] };
const classify = (name: string, polish: boolean) => classifyBjcpMead({
    contractVersion: 1, edition: "2026",
    ingredients: [{ kind: "custom", name, group: "experimental", prominence: "noticeable" }],
    attributes: { sweetness: "sweet", carbonation: "still", strength: "sack" },
    ...(polish && { polish: { intended: true, variety: "dwojniak", distinctiveCharacter: true } }),
}, catalog);

test("distilled spirits fortify a Polish mead; liqueurs and other meads stay experimental", () => {
    assert.equal(classify("Brandy", true).recommendation?.code, "M4C");
    assert.equal(classify("Brandy", true).reasons.some(x => x.code === "EXPERIMENTAL_INGREDIENT"), false);
    assert.equal(classify("Orange liqueur", true).recommendation?.code, "M4F");
    assert.equal(classify("Brandy", false).recommendation?.code, "M4F");
    assert.equal(isDistilledSpirit("Liquor (e.g. Bourbon, Rum)"), true);
});

test("aging needs an established base style, and a barrel needs its wood", () => {
    assert.equal(applyBjcpAging("M1A", { wood: true, priorContents: false }), "M4D");
    assert.equal(applyBjcpAging("M1A", { wood: true, priorContents: true }), "M4E");
    assert.equal(applyBjcpAging("M1A", { wood: false, priorContents: true }), "M4F");
    assert.equal(applyBjcpAging("M4F", { wood: true, priorContents: true }), "M4F");
});
