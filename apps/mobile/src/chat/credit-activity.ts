import type { CreditActivityResponse } from "@meadtools/api-contract/contracts";

type CreditActivity = CreditActivityResponse["activities"][number];

/** Match the web wallet's labels, without showing payment prices or actions. */
export function creditActivityLabelKey(activity: Pick<CreditActivity, "kind" | "grantSource">) {
  switch (activity.kind) {
    case "usage": return "credits.activityUsage";
    case "purchase": return "credits.activityPurchase";
    case "grant": return activity.grantSource === "premium" ? "credits.activityPremiumGrant" : "credits.activityGrant";
    case "refund": return "credits.activityRefund";
    case "adjustment": return "credits.activityAdjustment";
  }
}
