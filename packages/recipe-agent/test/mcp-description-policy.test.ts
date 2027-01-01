import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  hostedAgentToolDefinitions,
  mcpAgentToolDefinitions,
  mcpServerInstructions,
  mcpToolDescriptionSourceHashes,
  mcpToolSourceDescriptions
} from "../src/index";

/**
 * Marketplace directories (for example the Claude connector directory) require
 * tool descriptions with no instructions about model behavior, other tools or
 * external instruction sources, and no hidden or encoded text.
 */
const toolNames = [
  ...new Set([
    ...mcpAgentToolDefinitions.map((tool) => tool.name),
    ...hostedAgentToolDefinitions.map((tool) => tool.name)
  ])
];
const imperativeVerbs =
  "use|call|fetch|cite|prefer|ask|resolve|report|omit|follow|choose|select|keep|disclose|compare|confirm|supply|pass|preserve|mark|combine|check|read|search|try|avoid|treat|make|include|set|provide|give|run|invoke|retry|always|first|then|do|send|put|look";
const sentenceImperative = new RegExp(
  `(?:^|[.;:!?]\\s+|\\(\\s*)(?:${imperativeVerbs})\\b`,
  "i"
);
const directiveWords =
  /\b(?:never|must(?! YAN)|should|do not|don't|you|your|yourself|instead of asking|as soon as)\b/i;
const hiddenText = /[^\x20-\x7e]/;

function policyProblems(text: string, self: string) {
  const problems: string[] = [];
  const named = toolNames.filter(
    (name) => name !== self && new RegExp(`\\b${name}\\b`).test(text)
  );
  if (named.length) problems.push(`names other tools: ${named.join(", ")}`);
  const imperative = text.match(sentenceImperative);
  if (imperative) problems.push(`imperative wording: "${imperative[0].trim()}"`);
  const directive = text.match(directiveWords);
  if (directive) problems.push(`directive wording: "${directive[0]}"`);
  if (hiddenText.test(text)) problems.push("non-printable or non-ASCII text");
  return problems;
}

function schemaTexts(node: unknown, path: string, out: Array<[string, string]>) {
  if (Array.isArray(node)) {
    node.forEach((value, index) => schemaTexts(value, `${path}[${index}]`, out));
    return;
  }
  if (!node || typeof node !== "object") return;
  for (const [key, value] of Object.entries(node)) {
    if ((key === "description" || key === "title") && typeof value === "string")
      out.push([`${path}.${key}`, value]);
    else schemaTexts(value, `${path}.${key}`, out);
  }
}

test("MCP tool descriptions are declarative and name no other tools", () => {
  const failures = mcpAgentToolDefinitions.flatMap((tool) =>
    policyProblems(tool.description, tool.name).map(
      (problem) => `${tool.name}: ${problem}`
    )
  );
  assert.deepEqual(failures, []);
});

test("MCP input and output schema descriptions are declarative and name no other tools", () => {
  const failures: string[] = [];
  for (const tool of mcpAgentToolDefinitions) {
    const texts: Array<[string, string]> = [];
    schemaTexts(tool.parameters, "input", texts);
    if ("outputSchema" in tool) schemaTexts(tool.outputSchema, "output", texts);
    for (const [path, text] of texts)
      for (const problem of policyProblems(text, tool.name))
        failures.push(`${tool.name} ${path}: ${problem}`);
  }
  assert.deepEqual(failures, []);
});

test("each MCP description was reviewed against the current shared description", () => {
  const stale = mcpAgentToolDefinitions.flatMap((tool) => {
    const current = createHash("sha256")
      .update(mcpToolSourceDescriptions[tool.name])
      .digest("hex")
      .slice(0, 16);
    return current === mcpToolDescriptionSourceHashes[tool.name]
      ? []
      : [
          `${tool.name}: shared description changed (now ${current}). Review mcpToolDescriptions.${tool.name} in src/mcp-descriptions.ts, then update its hash.`
        ];
  });
  assert.deepEqual(stale, []);
});

test("routing guidance removed from MCP descriptions is carried by the server instructions", () => {
  const missing: string[] = [];
  for (const tool of mcpAgentToolDefinitions) {
    const source = mcpToolSourceDescriptions[tool.name];
    for (const other of toolNames) {
      if (other === tool.name || !new RegExp(`\\b${other}\\b`).test(source))
        continue;
      for (const name of [tool.name, other])
        if (!new RegExp(`\\b${name}\\b`).test(mcpServerInstructions))
          missing.push(`${tool.name} -> ${other}: instructions omit ${name}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("hosted chat keeps its routing descriptions", () => {
  const hosted = (name: string) =>
    hostedAgentToolDefinitions.find((tool) => tool.name === name)?.description;
  assert.match(hosted("get_brew") ?? "", /search_wiki/);
  assert.match(hosted("build_recipe_draft") ?? "", /search_additives/);
  for (const tool of hostedAgentToolDefinitions) {
    const source = (mcpToolSourceDescriptions as Record<string, string>)[tool.name];
    // Hosted chat takes a smaller evaluate_recipe input, so it's described separately.
    if (source !== undefined && tool.name !== "evaluate_recipe") assert.equal(tool.description, source, tool.name);
  }
});
