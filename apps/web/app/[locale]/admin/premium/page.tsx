"use client";
import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PREMIUM_ADMIN_FILTERS } from "@meadtools/premium-domain";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import {
  AdminStatCard,
  MemberAccessPill,
  StatusPill,
  snapshotStats,
  usePremiumFormatters,
  usePremiumReport,
} from "@/components/admin/PremiumSummary";
import { AccountPagination } from "@/components/account/pagination";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const filterOptions = [
  ["source", ["all", "stripe", "kofi", "manual"]],
  ["interval", ["all", "month", "year", "unknown"]],
  ["status", PREMIUM_ADMIN_FILTERS],
] as const;

function PremiumWorkspace() {
  const { t } = useTranslation();
  const params = useSearchParams();
  const router = useRouter();
  const format = usePremiumFormatters();
  const { data, isLoading, isError } = usePremiumReport(params.toString());
  const update = (values: Record<string, string>) => {
    const next = new URLSearchParams(params);
    if (!("page" in values)) next.delete("page");
    for (const [key, value] of Object.entries(values)) {
      if (value && value !== "all") next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    router.replace(query ? `/admin/premium?${query}` : "/admin/premium", {
      scroll: false,
    });
  };
  const filterHref = (query: string) => `/admin/premium?${query}`;
  const activeStatus = params.get("status");
  const query = params.get("query") ?? "";
  const sources = data?.summary.sources;

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title={t("admin.premium.title", "Premium memberships")}
        description={t("admin.premium.description")}
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/admin/chat-access">
              {t("admin.premium.recoveryTools", "Chat access and recovery")}
            </Link>
          </Button>
        }
      />

      {isError ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 p-4 text-sm text-destructive"
        >
          {t("admin.premium.loadError")}
        </div>
      ) : null}
      {data && !data.premiumEnabled ? (
        <div
          role="status"
          className="rounded-md border p-4 text-sm text-muted-foreground"
        >
          {t("admin.premium.disabled")}
        </div>
      ) : null}

      <section className="space-y-3">
        <div className="grid grid-cols-2 border-l border-t lg:grid-cols-4">
          {snapshotStats.map(({ key, fallback, icon }) => (
            <AdminStatCard
              key={key}
              compact
              active={activeStatus === key}
              label={t(`admin.premium.stat.${key}`, fallback)}
              value={data?.summary[key]}
              href={filterHref(`status=${key}`)}
              icon={icon}
              loading={isLoading}
            />
          ))}
        </div>
        <p className="max-w-4xl text-xs text-muted-foreground">
          {data
            ? `${t("admin.premium.asOf", {
                date: format.dateTime(data.asOf),
                interpolation: { escapeValue: false },
              })} `
            : null}
          {t("admin.premium.snapshotHelp")}
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          {t("admin.premium.sources", "Current members by source")}
        </h2>
        <div className="grid border-l border-t sm:grid-cols-3">
          {(
            [
              ["stripe", "Stripe"],
              ["kofi", "Ko-fi"],
              ["manual", "Manual"],
            ] as const
          ).map(([key, fallback]) => (
            <div key={key} className="border-b border-r p-4">
              <Link
                href={filterHref(`source=${key}&status=current`)}
                className="block rounded-sm hover:text-primary"
              >
                <div className="text-sm text-muted-foreground">
                  {t(`admin.premium.${key}`, fallback)}
                </div>
                {sources ? (
                  <div className="mt-3 text-2xl font-semibold tabular-nums">
                    {sources[key]}
                  </div>
                ) : (
                  <Skeleton className="mt-3 h-8 w-16" />
                )}
              </Link>
              {sources && key === "stripe" ? (
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                  {(
                    [
                      ["monthly", "month"],
                      ["annual", "year"],
                      ["unknownInterval", "unknown"],
                    ] as const
                  )
                    .filter(
                      ([stat]) => stat !== "unknownInterval" || sources[stat],
                    )
                    .map(([stat, interval]) => (
                      <Link
                        key={stat}
                        className="hover:text-foreground hover:underline"
                        href={filterHref(
                          `source=stripe&status=current&interval=${interval}`,
                        )}
                      >
                        {t(`admin.premium.sourceDetail.${stat}`, {
                          count: sources[stat],
                        })}
                      </Link>
                    ))}
                </div>
              ) : null}
              {sources && key === "kofi" ? (
                <div className="mt-2 text-sm text-muted-foreground">
                  <Link
                    className="hover:text-foreground hover:underline"
                    href={filterHref(
                      "source=kofi&status=current&grandfathered=true",
                    )}
                  >
                    {t("admin.premium.sourceDetail.grandfathered", {
                      count: sources.grandfathered,
                    })}
                  </Link>
                </div>
              ) : null}
            </div>
          ))}
        </div>
        <p className="max-w-4xl text-xs text-muted-foreground">
          {t("admin.premium.sourcesHelp")}
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">
          {t("admin.premium.members", "Members")}
        </h2>
        <div className="grid items-end gap-3 md:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
          <form
            className="space-y-1 md:col-span-2 lg:col-span-1"
            onSubmit={(event) => {
              event.preventDefault();
              update({
                query: String(
                  new FormData(event.currentTarget).get("query") ?? "",
                ).trim(),
              });
            }}
          >
            <Label htmlFor="premium-query">
              {t("admin.premium.searchLabel", "Search")}
            </Label>
            <InputGroup>
              <InputGroupAddon>
                <Search className="size-4" />
              </InputGroupAddon>
              <InputGroupInput
                id="premium-query"
                name="query"
                type="search"
                placeholder={t("admin.premium.search")}
                key={query}
                defaultValue={query}
              />
              {query ? (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    title={t("clear", "Clear")}
                    onClick={() => update({ query: "" })}
                  >
                    <X />
                  </InputGroupButton>
                </InputGroupAddon>
              ) : null}
            </InputGroup>
          </form>
          {filterOptions.map(([key, values]) => (
            <div key={key} className="space-y-1">
              <Label htmlFor={`premium-${key}`}>
                {t(`admin.premium.filter.${key}`)}
              </Label>
              <Select
                value={params.get(key) ?? "all"}
                onValueChange={(value) => update({ [key]: value })}
              >
                <SelectTrigger id={`premium-${key}`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {values.map((value) => (
                    <SelectItem key={value} value={value}>
                      {value === "all"
                        ? t("admin.premium.all", "All")
                        : key === "status"
                          ? t(`admin.premium.stat.${value}`)
                          : t(`admin.premium.${value}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
        {params.get("grandfathered") ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => update({ grandfathered: "" })}
          >
            {t("admin.premium.grandfathered", "Grandfathered Ko-fi")}
            <X />
            <span className="sr-only">
              {t("admin.premium.clearFilter", "Clear filter")}
            </span>
          </Button>
        ) : null}

        <div
          className="overflow-x-auto rounded-md border"
          aria-busy={isLoading}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  {t("admin.premium.column.account", "Account")}
                </TableHead>
                <TableHead>
                  {t("admin.premium.column.memberships", "Memberships")}
                </TableHead>
                <TableHead>
                  {t("admin.premium.column.access", "Access")}
                </TableHead>
                <TableHead>
                  {t("admin.premium.column.billing", "Stripe billing")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 4 }, (_, index) => (
                  <TableRow key={index}>
                    {Array.from({ length: 4 }, (_, cell) => (
                      <TableCell key={cell}>
                        <Skeleton className="h-5 w-full max-w-40" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : data?.members.length ? (
                data.members.map((member) => (
                  <TableRow key={member.id} className="align-top">
                    <TableCell className="min-w-56">
                      <Link
                        className="font-medium hover:underline"
                        href={`/admin/users/${member.id}`}
                      >
                        {member.name || member.email}
                      </Link>
                      {member.name ? (
                        <div className="break-all text-muted-foreground">
                          {member.email}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="min-w-56">
                      <ul className="space-y-1">
                        {member.memberships.map((m) => (
                          <li
                            key={m.source}
                            className="flex flex-wrap items-center gap-x-2"
                          >
                            <span className="font-medium">
                              {t(`admin.premium.${m.source}`)}
                            </span>
                            <span className="text-muted-foreground">
                              {m.revokedAt
                                ? t("admin.premium.revokedOn", {
                                    date: format.date(m.revokedAt),
                                  })
                                : t("admin.premium.throughDate", {
                                    date: format.date(m.paidThrough),
                                  })}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <MemberAccessPill member={member} />
                        {member.attention ? (
                          <StatusPill tone="warning">
                            {t("admin.premium.stat.attention")}
                          </StatusPill>
                        ) : null}
                        {member.expiring ? (
                          <StatusPill>
                            {t("admin.premium.endingSoon")}
                          </StatusPill>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {member.subscriptionStatus ? (
                        <>
                          <div className="text-foreground">
                            {t(`admin.premium.${member.interval ?? "unknown"}`)}
                            {" · "}
                            {member.subscriptionStatus}
                          </div>
                          {member.cancelAtRenewal ? (
                            <div>{t("admin.premium.stat.canceling")}</div>
                          ) : null}
                        </>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="h-28 text-center text-muted-foreground"
                  >
                    {t("admin.premium.empty")}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        {data ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {t("admin.premium.total", { count: data.totalCount })}
            </p>
            {data.totalPages > 1 ? (
              <AccountPagination
                page={data.page}
                totalPages={data.totalPages}
                canPrev={data.page > 1}
                canNext={data.page < data.totalPages}
                onPrev={() => update({ page: String(data.page - 1) })}
                onNext={() => update({ page: String(data.page + 1) })}
                onGoTo={(page) => update({ page: String(page) })}
              />
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="space-y-4 border-t pt-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold">
              {t("admin.premium.reporting", "Payments and activity")}
            </h2>
            <p className="text-sm text-muted-foreground">
              {data
                ? t("admin.premium.window", {
                    from: format.dateTime(data.from),
                    to: format.dateTime(data.to),
                  })
                : null}
            </p>
          </div>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              const from = String(fields.get("from") ?? "");
              const to = String(fields.get("to") ?? "");
              update({
                from: from ? `${from}T00:00:00.000Z` : "",
                to: to ? `${to}T00:00:00.000Z` : "",
              });
            }}
          >
            <div className="space-y-1">
              <Label htmlFor="premium-from">{t("admin.premium.from")}</Label>
              <Input
                id="premium-from"
                type="date"
                name="from"
                className="w-40"
                key={params.get("from") ?? ""}
                defaultValue={params.get("from")?.slice(0, 10) ?? ""}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="premium-to">{t("admin.premium.to")}</Label>
              <Input
                id="premium-to"
                type="date"
                name="to"
                className="w-40"
                key={params.get("to") ?? ""}
                defaultValue={params.get("to")?.slice(0, 10) ?? ""}
              />
            </div>
            <Button type="submit" variant="secondary">
              {t("admin.premium.apply")}
            </Button>
          </form>
        </div>

        <div className="grid grid-cols-2 border-l border-t lg:grid-cols-4">
          {(
            [
              "firstRecordedAccounts",
              "currentTermsEnding",
              "stripeInvoices",
              "kofiPayments",
            ] as const
          ).map((key) => (
            <AdminStatCard
              key={key}
              compact
              label={t(`admin.premium.history.${key}.label`)}
              value={data?.history[key]}
              detail={t(`admin.premium.history.${key}.detail`)}
              loading={isLoading}
            />
          ))}
        </div>

        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  {t("admin.premium.column.source", "Source")}
                </TableHead>
                <TableHead>
                  {t("admin.premium.column.currency", "Currency")}
                </TableHead>
                <TableHead className="text-right">
                  {t("admin.premium.collected")}
                </TableHead>
                <TableHead className="text-right">
                  {t("admin.premium.refunds")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.payments.length ? (
                data.payments.map((p) => (
                  <TableRow key={`${p.source}-${p.currency}`}>
                    <TableCell className="font-medium">
                      {t(`admin.premium.${p.source}`)}
                    </TableCell>
                    <TableCell>{p.currency}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {format.money(p.collectedCents, p.currency)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {p.cumulativeRefundsCents === null
                        ? t("admin.premium.unavailable")
                        : format.money(p.cumulativeRefundsCents, p.currency)}
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="h-20 text-center text-muted-foreground"
                  >
                    {isLoading
                      ? t("admin.premium.loading")
                      : t("admin.premium.noPayments")}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <ul className="max-w-4xl list-disc space-y-1 pl-5 text-xs text-muted-foreground">
          <li>{t("admin.premium.historyHelp")}</li>
          <li>{t("admin.premium.revenueHelp")}</li>
        </ul>
      </section>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <PremiumWorkspace />
    </Suspense>
  );
}
