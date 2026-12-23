"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslation } from "react-i18next";
import { useAuthToken } from "@/hooks/auth/useAuthToken";
import { usePremiumAccess } from "@/hooks/reactQuery/usePremiumAccess";
import type { PremiumCheckoutResponse, PremiumPortalResponse } from "@meadtools/api-contract/contracts";
import { useToast } from "@/hooks/use-toast";
import Header from "./header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function PremiumAccount() {
  const { t, i18n } = useTranslation();
  const searchParams = useSearchParams();
  const token = useAuthToken();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);
  const { toast } = useToast();
  const claimed = useRef(false);

  const headers = useCallback(
    () => ({
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    }),
    [token]
  );

  const premiumQuery = usePremiumAccess();
  const status = premiumQuery.data ?? null;
  const { refetch, isError, errorUpdatedAt } = premiumQuery;

  useEffect(() => {
    if (isError) toast({ description: t("premium.loadFailed"), variant: "destructive" });
  }, [isError, errorUpdatedAt, t, toast]);

  useEffect(() => {
    const claim = searchParams.get("claim");
    if (!claim || claimed.current) return;
    claimed.current = true;
    const url = new URL(window.location.href);
    url.searchParams.delete("claim");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    void (async () => {
      setBusy(true);
      try {
        const response = await fetch("/api/account/premium/kofi/claim", {
          method: "POST",
          headers: { ...headers(), "Content-Type": "application/json" },
          body: JSON.stringify({ token: claim })
        });
        if (!response.ok) throw new Error("Ko-fi claim failed");
        toast({ description: t("premium.linked") });
        await refetch();
      } catch {
        toast({ description: t("premium.claimFailed"), variant: "destructive" });
      } finally {
        setBusy(false);
      }
    })();
  }, [headers, refetch, searchParams, t, toast]);

  const sendLink = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setSendingLink(true);
    try {
      const response = await fetch("/api/account/premium/kofi/link", {
        method: "POST",
        headers: { ...headers(), "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });
      if (!response.ok) throw new Error("Ko-fi link request failed");
      toast({ description: t("premium.sent") });
    } catch {
      toast({ description: t("premium.requestFailed"), variant: "destructive" });
    } finally {
      setBusy(false);
      setSendingLink(false);
    }
  };

  const openStripe = async (path: "checkout" | "portal", interval: "month" | "year" = "month") => {
    setBusy(true);
    try {
      const response = await fetch(`/api/account/premium/stripe/${path}`, {
        method: "POST",
        headers: { ...headers(), "Content-Type": "application/json" },
        ...(path === "checkout" ? { body: JSON.stringify({ interval }) } : {})
      });
      if (!response.ok) {
        throw new Error("Stripe billing request failed");
      }
      const result = (await response.json()) as
        | PremiumCheckoutResponse
        | PremiumPortalResponse;
      const destination = new URL(result.url);
      if (
        destination.protocol !== "https:" ||
        !["checkout.stripe.com", "billing.stripe.com"].includes(
          destination.hostname
        )
      ) {
        throw new Error("Unexpected Stripe destination");
      }
      window.location.assign(destination.toString());
    } catch {
      toast({ description: t("premium.stripeFailed"), variant: "destructive" });
      setBusy(false);
    }
  };

  const changePlan = async (interval: "month" | "year") => {
    setBusy(true);
    try {
      const response = await fetch("/api/account/premium/stripe/plan", {
        method: "POST", headers: { ...headers(), "Content-Type": "application/json" },
        body: JSON.stringify({ interval })
      });
      if (!response.ok) throw new Error("Plan change failed");
      toast({ description: t("premium.planChangeSaved") });
      await refetch();
    } catch { toast({ description: t("premium.planChangeFailed"), variant: "destructive" }); }
    finally { setBusy(false); }
  };

  return (
    <main className="relative w-11/12 max-w-[1200px] rounded-xl bg-background px-4 py-6 sm:px-12 sm:py-8 space-y-5">
      <Header />
      <h1 className="text-2xl font-semibold sm:pt-10">{t("premium.title")}</h1>
      <p className="text-muted-foreground">
        {t(
          status ? (status.subscriptionsEnabled
            ? (status.annualSubscriptionsEnabled ? "premium.bundleAvailableAnnual" : "premium.bundleAvailable")
            : "premium.bundleComingSoon") : "premium.bundleSummary"
        )}
      </p>
      {status && (
        <p role="status">
          {status.paymentRestricted
            ? t("premium.restricted")
            : status.premiumEnabled && status.paidThrough
              ? t("premium.active", {
                  date: new Intl.DateTimeFormat(i18n.resolvedLanguage, {
                    dateStyle: "medium"
                  }).format(new Date(status.paidThrough))
                })
              : status.entitled
                ? t("premium.pendingLaunch")
                : t("premium.inactive")}
        </p>
      )}
      {status?.stripeLinked && (
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => void openStripe("portal")}
        >
          {t("premium.manageStripe")}
        </Button>
      )}
      {status?.subscriptionsEnabled &&
        !status.premiumEnabled &&
        !status.paymentRestricted && (
          <div className="space-y-2">
            <Button
              type="button"
              disabled={busy}
              onClick={() => void openStripe("checkout")}
            >
              {t("premium.subscribeStripe")}
            </Button>
            {status.annualSubscriptionsEnabled && (
              <div className="space-y-2">
                <Button type="button" variant="outline" disabled={busy} onClick={() => void openStripe("checkout", "year")}>
                  {t("premium.subscribeAnnual")}
                </Button>
                <p className="text-sm text-muted-foreground">{t("premium.annualTerms")}</p>
              </div>
            )}
            {status.kofiJoinUrl && (
              <div>
                <a
                  className="text-primary underline"
                  href={status.kofiJoinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("premium.subscribeKofi")}
                </a>
                <p className="text-sm text-muted-foreground">
                  {t("premium.kofiSubscribeHelp")}
                </p>
              </div>
            )}
          </div>
        )}
      {status?.stripeLinked && status.premiumEnabled && status.billingInterval && (
        <section aria-labelledby="premium-billing-title" className="space-y-3">
          <h2 id="premium-billing-title" className="text-xl font-semibold">{t("premium.billingTitle")}</h2>
          <p>{t(status.billingInterval === "year" ? "premium.annualBillingSummary" : "premium.monthlyTerms")}</p>
          {status.renewalCanceled && status.paidThrough && (
            <p role="status">{t("premium.renewalCanceled", { date: new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: "medium" }).format(new Date(status.paidThrough)) })}</p>
          )}
          {status.scheduledBillingInterval && <p role="status">{t(status.scheduledBillingInterval === "year" ? "premium.scheduledAnnual" : "premium.scheduledMonthly")}</p>}
          {(status.scheduledBillingInterval || status.billingInterval === "year" || status.annualSubscriptionsEnabled) && (
            <Button type="button" variant="outline" disabled={busy || status.renewalCanceled} onClick={() => void changePlan(status.scheduledBillingInterval ? status.billingInterval! : status.billingInterval === "year" ? "month" : "year")}>
              {t(status.scheduledBillingInterval ? "premium.keepCurrentPlan" : status.billingInterval === "year" ? "premium.switchMonthly" : "premium.switchAnnual")}
            </Button>
          )}
          <p className="text-sm text-muted-foreground">{t("premium.switchTerms")}</p>
        </section>
      )}
      <section aria-labelledby="premium-benefits-title" className="space-y-3">
        <h2 id="premium-benefits-title" className="text-xl font-semibold">{t("premium.benefits.title")}</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {(["inventory", "equipment", "images", "qr", "credits", "mcp"] as const).map((benefit) => (
            <li key={benefit} className="rounded-lg border p-4 space-y-1">
              <h3 className="font-medium">{t(`premium.benefits.${benefit}.title`)}</h3>
              <p className="text-sm text-muted-foreground">{t(`premium.benefits.${benefit}.description`)}</p>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">{t("premium.benefits.free")}</p>
        <p className="text-sm text-muted-foreground">{t("premium.benefits.creditsHelp")}</p>
        <p className="text-sm text-muted-foreground">{t("premium.benefits.retention")}</p>
      </section>
      {status?.kofiLinked ? (
        <p>{t("premium.kofiLinked")}</p>
      ) : status ? (
        <form onSubmit={sendLink} className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {t("premium.supporterLinkHelp")}
          </p>
          <label
            htmlFor="kofi-payer-email"
            className="block text-sm font-medium"
          >
            {t("premium.kofiEmail")}
          </label>
          <Input
            id="kofi-payer-email"
            type="email"
            autoComplete="email"
            required
            maxLength={255}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Button type="submit" disabled={busy}>
            {t(sendingLink ? "premium.sending" : "premium.sendLink")}
          </Button>
        </form>
      ) : null}
      <Link className="block w-fit text-primary underline" href="/integrations/mcp">
        {t("premium.mcpGuideLink")}
      </Link>
    </main>
  );
}
