import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ActivityIndicator, AppState, Switch, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";

import type { AccountDeletionSummaryResponse } from "@meadtools/api-contract";
import { MeadToolsApiError } from "@meadtools/api-client";

import { Button } from "@/components/button";
import {
  AccountScrollScreen,
  createAccountStyles
} from "@/account/account-sections";
import { useThemeColors } from "@/hooks/useThemeColors";
import { discardAccountOutbox } from "@/outbox/entry-outbox-provider";
import { useApiClient, useSession } from "@/providers/app-providers";

/** The warnings for what deleting the account removes or ends. */
function deletionWarnings(
  summary: AccountDeletionSummaryResponse,
  t: TFunction,
  language: string
) {
  return [
    t("accountDeletion.self.removes"),
    summary.premiumPaidThrough
      ? t("accountDeletion.self.premium", {
          date: new Date(summary.premiumPaidThrough).toLocaleDateString(
            language
          )
        })
      : null,
    summary.hasStripeSubscription ? t("accountDeletion.self.stripe") : null,
    summary.creditBalance > 0
      ? t("accountDeletion.self.credits", { count: summary.creditBalance })
      : null,
    summary.hasKofiLink ? t("accountDeletion.self.kofi") : null
  ].filter((warning): warning is string => Boolean(warning));
}

/**
 * Delete account (#669): shows what is lost, then emails a one-time link.
 * Deletion happens on the link's web page. When the app comes back and the
 * account is gone, its unsent entries are discarded and the app signs out.
 */
export default function DeleteAccountScreen() {
  const { colors } = useThemeColors();
  const styles = createAccountStyles(colors);
  const { t, i18n } = useTranslation();
  const apiClient = useApiClient();
  const { session, signOut } = useSession();
  const userId = session?.id ?? null;
  const [keepPublicRecipes, setKeepPublicRecipes] = useState(false);

  const summary = useQuery({
    queryKey: ["account-deletion-summary", userId],
    queryFn: () => apiClient.getAccountDeletionSummary(),
    enabled: userId !== null,
    retry: false
  });
  const send = useMutation({
    mutationFn: () => apiClient.requestAccountDeletion({ keepPublicRecipes })
  });

  // After the link is sent, check again each time the app returns: once the
  // account is gone, its requests are refused.
  const accountGone =
    summary.error instanceof MeadToolsApiError &&
    [401, 404].includes(summary.error.status);
  useEffect(() => {
    if (!send.isSuccess) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void summary.refetch();
    });
    return () => subscription.remove();
  }, [send.isSuccess, summary]);
  useEffect(() => {
    if (!accountGone || userId === null) return;
    void discardAccountOutbox(userId).finally(() => void signOut());
  }, [accountGone, signOut, userId]);

  const sendStatus =
    send.error instanceof MeadToolsApiError ? send.error.status : null;
  const sendError =
    sendStatus === 403
      ? t("accountDeletion.self.protected")
      : sendStatus === 429
        ? t("accountDeletion.self.cooldown")
        : t("accountDeletion.self.error");
  const data = summary.data;

  return (
    <AccountScrollScreen queryKeys={["account-deletion-summary"]}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.email}>
          {t("accountDeletion.self.dialogTitle")}
        </Text>
        {summary.isPending ? (
          <ActivityIndicator
            color={colors.accent}
            accessibilityLabel={t("accountDeletion.self.loading")}
          />
        ) : null}
        {summary.isError && !accountGone ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {t("accountDeletion.self.error")}
          </Text>
        ) : null}
        {data ? (
          <View style={styles.field}>
            {deletionWarnings(data, t, i18n.language).map((warning) => (
              <Text
                key={warning}
                style={styles.settingLabel}
              >{`• ${warning}`}</Text>
            ))}
          </View>
        ) : null}
        {data && data.publicRecipeCount > 0 && !send.isSuccess ? (
          <View style={styles.field}>
            <View style={styles.avatarSetting}>
              <Text style={[styles.settingLabel, styles.identity]}>
                {t("accountDeletion.self.recipesKeep")}
              </Text>
              <Switch
                accessibilityLabel={t("accountDeletion.self.recipesKeep")}
                style={{ alignSelf: "center" }}
                value={keepPublicRecipes}
                onValueChange={setKeepPublicRecipes}
              />
            </View>
            <Text style={styles.label}>
              {keepPublicRecipes
                ? t("accountDeletion.self.recipesKeepNote")
                : t("accountDeletion.self.mobileRecipesDeleted", {
                    count: data.publicRecipeCount
                  })}
            </Text>
          </View>
        ) : null}
        {data && !data.canDelete ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {t("accountDeletion.self.protected")}
          </Text>
        ) : null}
        {send.isSuccess ? (
          <Text accessibilityLiveRegion="polite" style={styles.settingLabel}>
            {t("accountDeletion.self.sent", { email: send.data.email })}
          </Text>
        ) : null}
        {send.isError ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {sendError}
          </Text>
        ) : null}
        {data && !send.isSuccess ? (
          <Button
            busy={send.isPending}
            destructive
            disabled={!data.canDelete || send.isPending}
            label={t("accountDeletion.self.send")}
            onPress={() => send.mutate()}
          />
        ) : null}
      </View>
    </AccountScrollScreen>
  );
}
