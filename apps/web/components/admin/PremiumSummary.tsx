"use client";
import type { ComponentType, ReactNode } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarClock,
  Crown,
  Ban,
  CalendarX,
  CircleSlash,
  Hourglass,
  UserCheck,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useFetchWithAuth } from "@/hooks/auth/useFetchWithAuth";
import type {
  AdminPremiumMemberResponse,
  AdminPremiumReportResponse,
} from "@meadtools/api-contract/contracts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export const premiumQueryKey = ["admin-premium"] as const;

export function usePremiumReport(search = "") {
  const fetchWithAuth = useFetchWithAuth();
  return useQuery({
    queryKey: [...premiumQueryKey, "report", search],
    queryFn: () =>
      fetchWithAuth<AdminPremiumReportResponse>(`/api/admin/premium?${search}`),
    staleTime: 30_000,
  });
}

/** Premium terms are stored in UTC; show them that way so admins see one boundary. */
export function usePremiumFormatters() {
  const { i18n } = useTranslation();
  const language = i18n.language;
  return {
    date: (value: string | null) =>
      value
        ? new Date(value).toLocaleDateString(language, {
            timeZone: "UTC",
            year: "numeric",
            month: "short",
            day: "numeric",
          })
        : "—",
    dateTime: (value: string | null) =>
      value
        ? new Date(value).toLocaleString(language, {
            timeZone: "UTC",
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
            timeZoneName: "short",
          })
        : "—",
    money: (cents: number, currency: string) =>
      (cents / 100).toLocaleString(language, { style: "currency", currency }),
  };
}

type PillTone = "default" | "positive" | "warning";

export function StatusPill({
  tone = "default",
  children,
}: {
  tone?: PillTone;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium",
        tone === "default" && "text-muted-foreground",
        tone === "positive" && "border-primary/60 text-foreground",
        tone === "warning" && "border-destructive/60 text-destructive",
      )}
    >
      {children}
    </span>
  );
}

export function MemberAccessPill({
  member,
}: {
  member: Pick<AdminPremiumMemberResponse, "effective" | "current">;
}) {
  const { t } = useTranslation();
  if (member.effective)
    return (
      <StatusPill tone="positive">
        {t("admin.premium.accessEffective", "Has access")}
      </StatusPill>
    );
  if (member.current)
    return (
      <StatusPill tone="warning">
        {t("admin.premium.accessBlocked", "Access blocked")}
      </StatusPill>
    );
  return <StatusPill>{t("admin.premium.accessNone", "No access")}</StatusPill>;
}

/** Same bordered grid cell as the admin overview. */
export function AdminStatCard({
  label,
  value,
  detail,
  href,
  icon: Icon,
  loading,
  compact,
  active,
}: {
  label: string;
  value?: ReactNode;
  detail?: ReactNode;
  href?: string;
  icon?: ComponentType<{ className?: string }>;
  loading?: boolean;
  compact?: boolean;
  active?: boolean;
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3 text-sm text-muted-foreground">
        <span>{label}</span>
        {Icon ? <Icon className="size-4 shrink-0" /> : null}
      </div>
      {loading ? (
        <Skeleton className={cn("h-9 w-20", compact ? "mt-3" : "mt-5")} />
      ) : (
        <div
          className={cn(
            "font-semibold tabular-nums",
            compact ? "mt-3 text-2xl" : "mt-5 text-3xl",
          )}
        >
          {value ?? 0}
        </div>
      )}
      {detail ? (
        <div className="mt-2 text-sm text-muted-foreground">{detail}</div>
      ) : null}
    </>
  );
  const className = cn(
    "border-b border-r transition-colors",
    compact ? "p-4" : "min-h-36 p-5",
    active && "bg-muted/50",
  );
  return href ? (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(className, "hover:bg-muted/50")}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

export const snapshotStats = [
  { key: "current", fallback: "Current members", icon: Crown },
  { key: "effective", fallback: "With access", icon: UserCheck },
  { key: "blocked", fallback: "Access blocked", icon: Ban },
  { key: "attention", fallback: "Needs attention", icon: AlertTriangle },
  { key: "expiring", fallback: "Ending within 30 days", icon: Hourglass },
  { key: "canceling", fallback: "Renewal canceled", icon: CalendarClock },
  { key: "expired", fallback: "Expired", icon: CalendarX },
  { key: "revoked", fallback: "Revoked", icon: CircleSlash },
] as const;

/** Compact Premium row for the admin overview. */
export function PremiumOverview() {
  const { t } = useTranslation();
  const { data, isLoading, isError } = usePremiumReport();
  const stats = snapshotStats.filter(({ key }) =>
    ["effective", "expiring", "canceling", "attention"].includes(key),
  );
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">
            {t("admin.nav.premium", "Premium")}
          </h2>
          {data && !data.premiumEnabled ? (
            <p className="text-sm text-muted-foreground">
              {t("admin.premium.disabled")}
            </p>
          ) : null}
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href="/admin/premium">
            {t("admin.premium.viewMemberships", "View memberships")}
          </Link>
        </Button>
      </div>
      {isError ? (
        <div className="rounded-md border border-destructive/40 p-4 text-sm text-destructive">
          {t("admin.premium.loadError")}
        </div>
      ) : (
        <div className="grid border-l border-t sm:grid-cols-2 lg:grid-cols-4">
          {stats.map(({ key, fallback, icon }) => (
            <AdminStatCard
              key={key}
              label={t(`admin.premium.stat.${key}`, fallback)}
              value={data?.summary[key]}
              detail={
                key === "effective" && data?.summary.blocked
                  ? t("admin.premium.blockedDetail", "{{count}} blocked", {
                      count: data.summary.blocked,
                    })
                  : undefined
              }
              href={`/admin/premium?status=${key}`}
              icon={icon}
              loading={isLoading}
            />
          ))}
        </div>
      )}
    </section>
  );
}
