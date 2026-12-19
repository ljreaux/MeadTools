"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type {
  AccountDeletionRequestResponse,
  AccountDeletionSummaryResponse
} from "@meadtools/api-contract/contracts";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useFetchWithAuth } from "@/hooks/auth/useFetchWithAuth";

/** The warnings shared by the request dialog and the confirmation page. */
export function DeletionWarnings({ summary }: { summary: AccountDeletionSummaryResponse }) {
  const { t, i18n } = useTranslation();
  const warnings = [
    t("accountDeletion.self.removes"),
    summary.premiumPaidThrough
      ? t("accountDeletion.self.premium", {
          date: new Date(summary.premiumPaidThrough).toLocaleDateString(i18n.language),
          // React escapes the text; i18next's HTML escaping would show "&#x2F;".
          interpolation: { escapeValue: false }
        })
      : null,
    summary.hasStripeSubscription ? t("accountDeletion.self.stripe") : null,
    summary.creditBalance > 0 ? t("accountDeletion.self.credits", { count: summary.creditBalance }) : null,
    summary.hasKofiLink ? t("accountDeletion.self.kofi") : null
  ].filter((warning): warning is string => Boolean(warning));

  return (
    <ul className="list-disc space-y-1 pl-5 text-sm">
      {warnings.map((warning) => (
        <li key={warning}>{warning}</li>
      ))}
    </ul>
  );
}

/**
 * Account settings section that emails a one-time deletion link (#669).
 * Nothing is deleted until the person confirms on the link's page.
 */
export function DeleteAccountSection() {
  const { t } = useTranslation();
  const fetchWithAuth = useFetchWithAuth();
  const [open, setOpen] = useState(false);
  const [keep, setKeep] = useState<"delete" | "keep">("delete");
  const summary = useQuery({
    queryKey: ["account-deletion-summary"],
    queryFn: () => fetchWithAuth<AccountDeletionSummaryResponse>("/api/account/deletion"),
    enabled: open
  });
  const send = useMutation({
    mutationFn: () =>
      fetchWithAuth<AccountDeletionRequestResponse>("/api/account/deletion", {
        method: "POST",
        body: JSON.stringify({ keepPublicRecipes: keep === "keep" })
      })
  });
  const status = (send.error as { status?: number } | null)?.status;
  const sendError =
    status === 403
      ? t("accountDeletion.self.protected")
      : status === 429
        ? t("accountDeletion.self.cooldown")
        : t("accountDeletion.self.error");

  return (
    <section aria-labelledby="delete-account-title" className="space-y-2 border-t pt-4">
      <h2 id="delete-account-title" className="text-lg font-semibold">
        {t("accountDeletion.self.title")}
      </h2>
      <p className="text-sm text-muted-foreground">{t("accountDeletion.self.description")}</p>
      <Button type="button" variant="destructive" onClick={() => { send.reset(); setOpen(true); }}>
        {t("accountDeletion.self.open")}
      </Button>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("accountDeletion.self.dialogTitle")}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-4 text-foreground">
                {summary.data ? (
                  <>
                    <DeletionWarnings summary={summary.data} />
                    {summary.data.publicRecipeCount > 0 && !send.isSuccess ? (
                      <fieldset className="space-y-2">
                        <legend className="text-sm font-medium">
                          {t("accountDeletion.self.recipesTitle", { count: summary.data.publicRecipeCount })}
                        </legend>
                        <RadioGroup value={keep} onValueChange={(value) => setKeep(value as "delete" | "keep")}>
                          <label className="flex items-center gap-2 text-sm">
                            <RadioGroupItem value="delete" />
                            {t("accountDeletion.self.recipesDelete")}
                          </label>
                          <label className="flex items-center gap-2 text-sm">
                            <RadioGroupItem value="keep" />
                            {t("accountDeletion.self.recipesKeep")}
                          </label>
                        </RadioGroup>
                        {keep === "keep" ? (
                          <p className="text-xs text-muted-foreground">{t("accountDeletion.self.recipesKeepNote")}</p>
                        ) : null}
                      </fieldset>
                    ) : null}
                    {!summary.data.canDelete ? (
                      <p className="text-sm text-destructive">{t("accountDeletion.self.protected")}</p>
                    ) : null}
                    {send.isSuccess ? (
                      <p role="status" className="text-sm font-medium">
                        {t("accountDeletion.self.sent", { email: send.data.email, interpolation: { escapeValue: false } })}
                      </p>
                    ) : null}
                    {send.isError ? <p role="alert" className="text-sm text-destructive">{sendError}</p> : null}
                  </>
                ) : summary.isError ? (
                  <p role="alert" className="text-sm text-destructive">{t("accountDeletion.self.error")}</p>
                ) : (
                  <p className="text-sm text-muted-foreground">{t("accountDeletion.self.loading")}</p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{send.isSuccess ? t("accountDeletion.self.close") : t("cancel")}</AlertDialogCancel>
            {!send.isSuccess ? (
              <LoadingButton
                type="button"
                variant="destructive"
                loading={send.isPending}
                disabled={!summary.data?.canDelete}
                onClick={() => send.mutate()}
              >
                {t("accountDeletion.self.send")}
              </LoadingButton>
            ) : null}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
