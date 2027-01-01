"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { signOut } from "next-auth/react";
import { useTranslation } from "react-i18next";
import type { AccountDeletionSummaryResponse } from "@meadtools/api-contract/contracts";

import { DeletionWarnings } from "@/components/account/DeleteAccountSection";
import { LoadingButton } from "@/components/ui/LoadingButton";
import { clearStoredAccessToken } from "@/lib/auth/client-token";

export function ConfirmDeletion({
  token,
  summary,
  keepPublicRecipes
}: {
  token: string;
  summary: AccountDeletionSummaryResponse;
  keepPublicRecipes: boolean;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const confirm = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/account/deletion/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token })
      });
      if (!response.ok) throw Object.assign(new Error("Deletion failed"), { status: response.status });
    },
    // Whatever browser this is, it shouldn't stay signed in to the gone account.
    onSuccess: async () => {
      clearStoredAccessToken();
      await signOut({ redirect: false }).catch(() => {});
      queryClient.clear();
    }
  });
  const status = (confirm.error as { status?: number } | null)?.status;

  if (confirm.isSuccess) {
    return <p role="status" className="font-medium">{t("accountDeletion.self.deleted")}</p>;
  }

  return (
    <div className="space-y-4">
      <p>{t("accountDeletion.self.confirmFor", { email: summary.email, interpolation: { escapeValue: false } })}</p>
      <DeletionWarnings summary={summary} />
      {summary.publicRecipeCount > 0 ? (
        <p className="text-sm">
          {keepPublicRecipes ? t("accountDeletion.self.confirmKeep") : t("accountDeletion.self.confirmDeleteRecipes")}
        </p>
      ) : null}
      {confirm.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {status === 400
            ? t("accountDeletion.self.invalid")
            : status === 409
              ? t("accountDeletion.self.billingError")
              : t("accountDeletion.self.confirmError")}
        </p>
      ) : null}
      <LoadingButton
        type="button"
        variant="destructive"
        loading={confirm.isPending}
        loadingText={t("accountDeletion.self.deleting")}
        disabled={status === 400}
        onClick={() => confirm.mutate()}
      >
        {t("accountDeletion.self.confirm")}
      </LoadingButton>
    </div>
  );
}
