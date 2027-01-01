"use client";
import { useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type {
  AdminPremiumDetailResponse,
  AdminPremiumManualRequestBody,
} from "@meadtools/api-contract/contracts";
import { useFetchWithAuth } from "@/hooks/auth/useFetchWithAuth";
import { useToast } from "@/hooks/use-toast";
import {
  MemberAccessPill,
  StatusPill,
  premiumQueryKey,
  usePremiumFormatters,
} from "./PremiumSummary";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";

export function PremiumUserManagement({ userId }: { userId: number }) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const format = usePremiumFormatters();
  const fetchWithAuth = useFetchWithAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: [...premiumQueryKey, "user", userId],
    queryFn: () =>
      fetchWithAuth<AdminPremiumDetailResponse>(`/api/admin/premium/${userId}`),
  });
  const [action, setAction] = useState<"grant" | "extend" | "revoke">("grant");
  const [paidThrough, setPaidThrough] = useState("");
  const [reason, setReason] = useState("");
  const [review, setReview] = useState<AdminPremiumManualRequestBody | null>(
    null,
  );
  const [error, setError] = useState("");
  const mutation = useMutation({
    mutationFn: (payload: AdminPremiumManualRequestBody) =>
      fetchWithAuth(`/api/admin/premium/${userId}`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setReview(null);
      setReason("");
      setPaidThrough("");
      setError("");
      toast({ description: t("admin.premium.saved") });
      queryClient.invalidateQueries({ queryKey: premiumQueryKey });
    },
    onError: () => {
      setError(t("admin.premium.changeError"));
      queryClient.invalidateQueries({ queryKey: premiumQueryKey });
    },
  });
  const auditDate = (snapshot: unknown) => {
    if (!snapshot || typeof snapshot !== "object") return "—";
    if ("revokedAt" in snapshot && typeof snapshot.revokedAt === "string")
      return t("admin.premium.revokedOn", {
        date: format.dateTime(snapshot.revokedAt),
      });
    return "paidThrough" in snapshot && typeof snapshot.paidThrough === "string"
      ? format.dateTime(snapshot.paidThrough)
      : "—";
  };
  const detail = query.data;
  const member = detail?.member;
  const manual = member?.memberships.find((m) => m.source === "manual");
  const manualActive =
    manual && !manual.revokedAt && new Date(manual.paidThrough) > new Date();
  const selectedAction =
    action === "grant" && manualActive
      ? "extend"
      : action !== "grant" && !manualActive
        ? "grant"
        : action;
  const yesNo = (value: boolean) =>
    value ? t("admin.premium.yes") : t("admin.premium.no");

  return (
    <section className="space-y-4 border-t pt-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl font-semibold">
          {t("admin.nav.premium", "Premium")}
        </h2>
        {member ? (
          <div className="flex flex-wrap gap-2">
            {member.customerUrl ? (
              <Button asChild size="sm" variant="outline">
                <a href={member.customerUrl} target="_blank" rel="noreferrer">
                  {t("admin.premium.stripeCustomer")}
                  <ExternalLink />
                </a>
              </Button>
            ) : null}
            {member.subscriptionUrl ? (
              <Button asChild size="sm" variant="outline">
                <a
                  href={member.subscriptionUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("admin.premium.stripeSubscription")}
                  <ExternalLink />
                </a>
              </Button>
            ) : null}
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/chat-access">
                {t("admin.premium.recoveryTools")}
              </Link>
            </Button>
          </div>
        ) : null}
      </div>

      {query.isLoading ? <Skeleton className="h-40 w-full" /> : null}
      {query.isError ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 p-4 text-sm text-destructive"
        >
          {t("admin.premium.loadError")}
        </div>
      ) : null}

      {detail && member ? (
        <>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>{t("admin.premium.status", "Status")}</CardTitle>
                <MemberAccessPill member={member} />
                {member.attention ? (
                  <StatusPill tone="warning">
                    {t("admin.premium.stat.attention")}
                  </StatusPill>
                ) : null}
                {member.cancelAtRenewal ? (
                  <StatusPill>{t("admin.premium.stat.canceling")}</StatusPill>
                ) : null}
                {member.grandfathered ? (
                  <StatusPill>{t("admin.premium.grandfathered")}</StatusPill>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {(
                  [
                    ["activeAccount", yesNo(member.active)],
                    ["paymentRestricted", yesNo(member.paymentRestricted)],
                    ["subscriptionStatus", member.subscriptionStatus ?? "—"],
                    [
                      "interval",
                      member.subscriptionStatus
                        ? t(`admin.premium.${member.interval ?? "unknown"}`)
                        : "—",
                    ],
                    [
                      "scheduledInterval",
                      member.scheduledInterval
                        ? t(`admin.premium.${member.scheduledInterval}`)
                        : "—",
                    ],
                    ["overdueAllowances", member.overdueAllowances],
                    ["openRecoveries", member.openRecoveries],
                  ] as const
                ).map(([key, value]) => (
                  <div key={key}>
                    <dt className="text-muted-foreground">
                      {t(`admin.premium.${key}`)}
                    </dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("admin.premium.column.source")}</TableHead>
                      <TableHead>{t("admin.premium.paidThrough")}</TableHead>
                      <TableHead>{t("admin.premium.column.state")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {member.memberships.length ? (
                      member.memberships.map((m) => (
                        <TableRow key={m.source}>
                          <TableCell className="font-medium">
                            {t(`admin.premium.${m.source}`)}
                          </TableCell>
                          <TableCell>
                            {format.dateTime(m.paidThrough)}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {m.revokedAt
                              ? t("admin.premium.revokedOn", {
                                  date: format.dateTime(m.revokedAt),
                                })
                              : new Date(m.paidThrough) > new Date()
                                ? t("admin.premium.termCurrent", "Current")
                                : t("admin.premium.termEnded", "Ended")}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell
                          colSpan={3}
                          className="h-16 text-center text-muted-foreground"
                        >
                          {t("admin.premium.noMemberships")}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("admin.premium.manualManagement")}</CardTitle>
              <CardDescription>{t("admin.premium.manualHelp")}</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  setError("");
                  const dateValue =
                    selectedAction === "revoke"
                      ? undefined
                      : new Date(`${paidThrough}Z`);
                  if (dateValue && !Number.isFinite(+dateValue)) {
                    setError(t("admin.premium.changeError"));
                    return;
                  }
                  setReview({
                    operationId: crypto.randomUUID(),
                    action: selectedAction,
                    reason: reason.trim(),
                    expectedUpdatedAt: manual?.updatedAt ?? null,
                    confirmed: true,
                    ...(dateValue
                      ? { paidThrough: dateValue.toISOString() }
                      : {}),
                  });
                }}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="manual-action">
                      {t("admin.premium.action")}
                    </Label>
                    <Select
                      key={manualActive ? "active" : "inactive"}
                      value={selectedAction}
                      onValueChange={(v) => setAction(v as typeof action)}
                    >
                      <SelectTrigger id="manual-action" className="w-full">
                        <SelectValue>
                          {t(`admin.premium.${selectedAction}`)}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {(manualActive ? ["extend", "revoke"] : ["grant"]).map(
                          (a) => (
                            <SelectItem value={a} key={a}>
                              {t(`admin.premium.${a}`)}
                            </SelectItem>
                          ),
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  {selectedAction !== "revoke" ? (
                    <div className="space-y-1">
                      <Label htmlFor="manual-through">
                        {t("admin.premium.paidThroughUtc")}
                      </Label>
                      <Input
                        id="manual-through"
                        type="datetime-local"
                        required
                        value={paidThrough}
                        onChange={(e) => setPaidThrough(e.target.value)}
                      />
                    </div>
                  ) : null}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="manual-reason">
                    {t("admin.premium.reason")}
                  </Label>
                  <Input
                    id="manual-reason"
                    value={reason}
                    required
                    maxLength={500}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  variant={
                    selectedAction === "revoke" ? "destructive" : "default"
                  }
                  disabled={!reason.trim()}
                >
                  {t("admin.premium.review")}
                </Button>
                {error && !review ? (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                ) : null}
              </form>
            </CardContent>
          </Card>

          <AlertDialog
            open={Boolean(review)}
            onOpenChange={(open) => {
              if (!open && !mutation.isPending) {
                setReview(null);
                setError("");
              }
            }}
          >
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {t("admin.premium.confirmTitle")}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {t("admin.premium.confirmHelp")}
                </AlertDialogDescription>
              </AlertDialogHeader>
              {review ? (
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-md border p-3 text-sm">
                  <dt className="text-muted-foreground">
                    {t("admin.premium.column.account")}
                  </dt>
                  <dd className="break-all font-medium">{member.email}</dd>
                  <dt className="text-muted-foreground">
                    {t("admin.premium.action")}
                  </dt>
                  <dd>{t(`admin.premium.${review.action}`)}</dd>
                  <dt className="text-muted-foreground">
                    {t("admin.premium.previousThrough")}
                  </dt>
                  <dd>{format.dateTime(manual?.paidThrough ?? null)}</dd>
                  <dt className="text-muted-foreground">
                    {t("admin.premium.paidThrough")}
                  </dt>
                  <dd>
                    {review.action === "revoke"
                      ? t("admin.premium.revokeNow")
                      : format.dateTime(review.paidThrough ?? null)}
                  </dd>
                  <dt className="text-muted-foreground">
                    {t("admin.premium.reason")}
                  </dt>
                  <dd className="break-words">{review.reason}</dd>
                </dl>
              ) : null}
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              <AlertDialogFooter>
                <AlertDialogCancel disabled={mutation.isPending}>
                  {t("cancel", "Cancel")}
                </AlertDialogCancel>
                <LoadingButton
                  type="button"
                  variant={
                    review?.action === "revoke" ? "destructive" : "default"
                  }
                  loading={mutation.isPending}
                  loadingText={t("admin.premium.saving")}
                  onClick={() => review && mutation.mutate(review)}
                >
                  {t("admin.premium.confirm")}
                </LoadingButton>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <Card>
            <CardHeader>
              <CardTitle>{t("admin.premium.paymentHistory")}</CardTitle>
              <CardDescription>
                {t("admin.premium.detailHistoryHelp")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("admin.premium.column.invoice")}</TableHead>
                      <TableHead>{t("admin.premium.column.paid")}</TableHead>
                      <TableHead>{t("admin.premium.interval")}</TableHead>
                      <TableHead>{t("admin.premium.paidThrough")}</TableHead>
                      <TableHead className="text-right">
                        {t("admin.premium.column.collected")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("admin.premium.column.refunded")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("admin.premium.grantedCredits")}
                      </TableHead>
                      <TableHead className="text-right">
                        {t("admin.premium.column.overdue")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.invoices.length ? (
                      detail.invoices.map((i) => (
                        <TableRow key={i.id}>
                          <TableCell className="max-w-48 truncate font-mono text-xs">
                            <span title={i.id}>{i.id}</span>
                            {i.allowancesStoppedAt ? (
                              <div className="font-sans text-muted-foreground">
                                {t("admin.premium.allowancesStoppedOn", {
                                  date: format.date(i.allowancesStoppedAt),
                                })}
                              </div>
                            ) : null}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {format.date(i.paidAt)}
                          </TableCell>
                          <TableCell>
                            {t(`admin.premium.${i.interval}`)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {format.date(i.paidThrough)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {format.money(i.collectedCents, "USD")}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {i.refundedCents
                              ? format.money(i.refundedCents, "USD")
                              : "—"}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {i.grantedCredits}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {i.overdueAllowances}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell
                          colSpan={8}
                          className="h-16 text-center text-muted-foreground"
                        >
                          {t("admin.premium.noInvoices")}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
              {detail.kofiPayments.length ? (
                <div className="overflow-x-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("admin.premium.kofi")}</TableHead>
                        <TableHead className="text-right">
                          {t("admin.premium.column.collected")}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {detail.kofiPayments.map((p, index) => (
                        <TableRow key={`${p.paidAt}-${index}`}>
                          <TableCell>{format.date(p.paidAt)}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {format.money(p.amountCents, p.currency)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("admin.premium.auditHistory")}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("admin.premium.column.date")}</TableHead>
                      <TableHead>{t("admin.premium.action")}</TableHead>
                      <TableHead>{t("admin.premium.column.admin")}</TableHead>
                      <TableHead>{t("admin.premium.column.change")}</TableHead>
                      <TableHead>{t("admin.premium.reason")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.changes.length ? (
                      detail.changes.map((c) => (
                        <TableRow key={c.operationId} className="align-top">
                          <TableCell className="whitespace-nowrap">
                            {format.dateTime(c.createdAt)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {t(`admin.premium.actionShort.${c.action}`)}
                          </TableCell>
                          <TableCell>
                            <Link
                              href={`/admin/users/${c.actorUserId}`}
                              className="hover:underline"
                            >
                              {t("admin.premium.actor", { id: c.actorUserId })}
                            </Link>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            {auditDate(c.before)} → {auditDate(c.after)}
                          </TableCell>
                          <TableCell className="min-w-48 break-words">
                            {c.reason}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell
                          colSpan={5}
                          className="h-16 text-center text-muted-foreground"
                        >
                          {t("admin.premium.noChanges")}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}
    </section>
  );
}
