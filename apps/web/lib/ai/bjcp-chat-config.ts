/** The free helper can change models independently of paid hosted chat. */
export const DEFAULT_BJCP_OPENAI_MODEL = "gpt-6-luna";

export function getBjcpModelSettings(
  environment: Readonly<Record<string, string | undefined>> = process.env,
) {
  return {
    model: environment.BJCP_OPENAI_MODEL?.trim() || DEFAULT_BJCP_OPENAI_MODEL,
    reasoningEffort: "medium" as const,
  };
}
