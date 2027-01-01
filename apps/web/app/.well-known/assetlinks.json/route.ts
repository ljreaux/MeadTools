import { androidAssetLinks } from "@/lib/app-links";

// The fingerprints come from the deployment's environment, read per request.
export const dynamic = "force-dynamic";

export function GET() {
  return androidAssetLinks();
}
