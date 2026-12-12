import { getOpenAiAppsChallenge } from "@/lib/mcp/openai-apps-challenge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return getOpenAiAppsChallenge();
}
