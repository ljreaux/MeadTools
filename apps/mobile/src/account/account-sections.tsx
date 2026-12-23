import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Keyboard,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View
} from "react-native";
import { useTranslation } from "react-i18next";

import {
  publicUsernameInputSchema,
  type AccountProfile,
  type UpdateAccountProfileInput
} from "@meadtools/api-contract";
import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";

import { TextField } from "@/components/text-field";
import { Button } from "@/components/button";
import { useThemeColors } from "@/hooks/useThemeColors";
import { KeyboardInsetView } from "@/layout/keyboard-inset";
import { useScrollContentWidth } from "@/layout/use-content-width";
import { numberFormat } from "@/number-format";
import { useApiClient, useSession } from "@/providers/app-providers";

/**
 * One Account screen: a readable-width scroll view whose pull to refresh
 * refetches the given account queries.
 */
export function AccountScrollScreen({
  queryKeys,
  children
}: {
  queryKeys: readonly AccountQueryKey[];
  children: ReactNode;
}) {
  const contentWidth = useScrollContentWidth("readable", spacing.xl);
  const { colors } = useThemeColors();
  const styles = createAccountStyles(colors);
  const { session } = useSession();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    if (!session) return;
    setRefreshing(true);
    try {
      await Promise.all(
        queryKeys.map((key) =>
          queryClient.refetchQueries({ queryKey: [key, session.id] })
        )
      );
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <KeyboardInsetView style={styles.keyboardInset}>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        onLayout={contentWidth.onLayout}
        contentContainerStyle={[styles.content, contentWidth.style]}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        refreshControl={
          session && queryKeys.length > 0 ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void refresh()}
            />
          ) : undefined
        }
        style={styles.screen}
      >
        {children}
      </ScrollView>
    </KeyboardInsetView>
  );
}

/** Every account query, refetched together by pull to refresh. */
export const accountQueryKeys = [
  "account-profile",
  "account-premium",
  "account-credits",
  "account-release-email",
  "account-deletion-summary",
  "chat-credit-activity"
] as const;

export type AccountQueryKey = (typeof accountQueryKeys)[number];

export function EmailPreferences({ userId }: { userId: number }) {
  const { colors } = useThemeColors();
  const styles = createAccountStyles(colors);
  const { t } = useTranslation();
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const queryKey = ["account-release-email", userId] as const;
  const preference = useQuery({
    queryKey,
    queryFn: () => apiClient.getReleaseEmailPreferences()
  });
  // The switch saves as soon as it changes, like the avatar setting.
  const save = useMutation({
    mutationFn: (optedIn: boolean) =>
      apiClient.updateReleaseEmailPreferences({ optedIn }),
    onSuccess: async (result) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, result);
    }
  });

  const optedIn = save.isPending
    ? save.variables
    : (preference.data?.optedIn ?? false);

  return (
    <View style={styles.card}>
      <View style={styles.field}>
        <Text accessibilityRole="header" style={styles.email}>
          {t("releaseEmails.title")}
        </Text>
        <Text style={styles.label}>
          {t("releaseEmails.settingsDescription")}
        </Text>
      </View>
      {preference.isPending ? (
        <ActivityIndicator
          color={colors.accent}
          accessibilityLabel={t("mobileAccount.loadingEmailPreference")}
        />
      ) : null}
      {preference.isLoadingError ? (
        <View style={styles.field}>
          <Text accessibilityRole="alert" style={styles.error}>
            {t("releaseEmails.loadError")}
          </Text>
          <Button
            disabled={preference.isFetching}
            label={t("mobileAccount.retry")}
            onPress={() => void preference.refetch()}
          />
        </View>
      ) : null}
      {preference.data ? (
        <View style={styles.field}>
          <View style={styles.avatarSetting}>
            <Text style={[styles.settingLabel, styles.identity]}>
              {t("releaseEmails.optIn")}
            </Text>
            {save.isPending ? (
              <ActivityIndicator color={colors.accent} />
            ) : null}
            <Switch
              accessibilityLabel={t("releaseEmails.optIn")}
              disabled={save.isPending}
              style={{ alignSelf: "center" }}
              value={optedIn}
              onValueChange={(value) => save.mutate(value)}
            />
          </View>
          {save.isSuccess ? (
            <Text accessibilityLiveRegion="polite" style={styles.label}>
              {t("releaseEmails.saved")}
            </Text>
          ) : null}
          {save.isError ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {t("releaseEmails.saveError")}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function AccountStatus({ userId }: { userId: number }) {
  const { colors } = useThemeColors();
  const styles = createAccountStyles(colors);
  const { t, i18n } = useTranslation();
  const apiClient = useApiClient();
  const premium = useQuery({
    queryKey: ["account-premium", userId],
    queryFn: () => apiClient.getPremiumStatus()
  });
  const credits = useQuery({
    queryKey: ["account-credits", userId],
    queryFn: () => apiClient.getCreditBalance()
  });
  const status = premium.data;
  let premiumLabel: string | undefined;

  if (status?.paymentRestricted) {
    premiumLabel = t("premium.restricted");
  } else if (status?.premiumEnabled && status.paidThrough) {
    const date = new Intl.DateTimeFormat(i18n.language, {
      dateStyle: "medium"
    }).format(new Date(status.paidThrough));
    premiumLabel = t("premium.active", { date });
  } else if (status?.entitled) {
    premiumLabel = t("mobileAccount.premiumUnavailable");
  } else if (status?.membershipExpired) {
    premiumLabel = t("mobileAccount.premiumExpired");
  } else if (status) {
    premiumLabel =
      status.membershipExpired === false
        ? t("mobileAccount.premiumFree")
        : t("premium.inactive");
  }

  return (
    <View style={styles.card}>
      <View style={styles.field}>
        <Text accessibilityRole="header" style={styles.email}>
          {t("premium.title")}
        </Text>
        {premium.isPending ? (
          <ActivityIndicator
            accessibilityLabel={t("mobileAccount.loadingPremium")}
            color={colors.accent}
          />
        ) : null}
        {premiumLabel ? (
          <Text style={styles.settingLabel}>{premiumLabel}</Text>
        ) : null}
        {premium.isError ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {t("premium.loadFailed")}
          </Text>
        ) : null}
      </View>
      <View accessible style={[styles.statRow, styles.divider]}>
        <Text style={[styles.settingLabel, styles.identity]}>
          {t("credits.available")}
        </Text>
        {credits.isPending ? (
          <ActivityIndicator
            accessibilityLabel={t("mobileAccount.loadingCredits")}
            color={colors.accent}
          />
        ) : null}
        {credits.data ? (
          <Text style={styles.statValue}>
            {numberFormat(i18n.language).format(credits.data.availableCredits)}
          </Text>
        ) : null}
      </View>
      {credits.isError ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {t("mobileAccount.creditsLoadFailed")}
        </Text>
      ) : null}
    </View>
  );
}

/** The signed-in account's profile, shared by the Account screens and the header button. */
export function useAccountProfile(userId: number) {
  const apiClient = useApiClient();
  return useQuery({
    queryKey: ["account-profile", userId] as const,
    queryFn: () => apiClient.getAccountProfile()
  });
}

/** The Google picture, when the account has one and chose to show it. */
export function accountAvatarUrl(profile: AccountProfile | undefined) {
  return profile?.isGoogleUser && profile.show_google_avatar
    ? profile.google_avatar_url
    : null;
}

/** Who is signed in, at the top of Account. */
export function AccountSummary({
  userId,
  email
}: {
  userId: number;
  email: string;
}) {
  const { colors } = useThemeColors();
  const styles = createAccountStyles(colors);
  const { t } = useTranslation();
  const profile = useAccountProfile(userId);
  const avatarUrl = accountAvatarUrl(profile.data);

  return (
    <View accessible style={[styles.card, styles.profileHeader]}>
      {avatarUrl ? <Image source={avatarUrl} style={styles.avatar} /> : null}
      <View style={styles.identity}>
        <Text style={styles.label}>{t("mobileNav.signedInAs")}</Text>
        <Text style={styles.email}>{profile.data?.email ?? email}</Text>
      </View>
    </View>
  );
}

export function ProfileSettings({
  userId,
  email
}: {
  userId: number;
  email: string;
}) {
  const { colors } = useThemeColors();
  const styles = createAccountStyles(colors);
  const { t } = useTranslation();
  const apiClient = useApiClient();
  const queryClient = useQueryClient();
  const queryKey = ["account-profile", userId] as const;
  const profile = useAccountProfile(userId);
  const [draft, setDraft] = useState<string | null>(null);
  const [invalidUsername, setInvalidUsername] = useState(false);
  const update = useMutation({
    mutationFn: (input: UpdateAccountProfileInput) =>
      apiClient.updateAccountProfile(input),
    onSuccess: async (saved, input) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<AccountProfile>(queryKey, (current) =>
        current ? { ...current, ...saved } : current
      );
      if (input.public_username !== undefined) setDraft(null);
    }
  });

  const savedUsername = profile.data?.public_username ?? "";
  const username = draft ?? savedUsername;
  const saveDisabled = update.isPending || username === savedUsername;
  const avatarUrl = accountAvatarUrl(profile.data);

  function saveUsername() {
    if (saveDisabled) return;

    const parsed = publicUsernameInputSchema.safeParse(username);
    setInvalidUsername(!parsed.success);
    if (!parsed.success) return;

    Keyboard.dismiss();
    if (parsed.data === savedUsername) {
      setDraft(null);
      return;
    }
    update.mutate({ public_username: parsed.data });
  }

  return (
    <View style={styles.card}>
      <View style={styles.profileHeader}>
        {avatarUrl ? <Image source={avatarUrl} style={styles.avatar} /> : null}
        <View style={styles.identity}>
          <Text style={styles.label}>{t("mobileNav.signedInAs")}</Text>
          <Text selectable style={styles.email}>
            {profile.data?.email ?? email}
          </Text>
        </View>
      </View>
      {profile.isPending ? (
        <ActivityIndicator
          accessibilityLabel={t("mobileAccount.loading")}
          color={colors.accent}
        />
      ) : null}
      {profile.isLoadingError ? (
        <View style={styles.field}>
          <Text accessibilityRole="alert" style={styles.error}>
            {t("accountPage.error")}
          </Text>
          <Button
            disabled={profile.isFetching}
            label={t("mobileAccount.retry")}
            onPress={() => void profile.refetch()}
          />
        </View>
      ) : null}
      {profile.data ? (
        <>
          <View style={styles.field}>
            <Text style={styles.label}>{t("publicUsername.label")}</Text>
            <TextField
              accessibilityLabel={t("publicUsername.label")}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!update.isPending}
              onChangeText={(value) => {
                setDraft(value);
                setInvalidUsername(false);
                if (!update.isIdle) update.reset();
              }}
              onSubmitEditing={saveUsername}
              placeholder={t("publicUsername.placeholder")}
              returnKeyType="done"
              value={username}
            />
            {invalidUsername ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {t("mobileAccount.usernameRequired")}
              </Text>
            ) : null}
            <Button
              busy={
                update.isPending &&
                update.variables?.public_username !== undefined
              }
              disabled={saveDisabled}
              label={t("mobileAccount.saveUsername")}
              onPress={saveUsername}
              primary
            />
            {update.variables?.public_username !== undefined ? (
              <ProfileUpdateFeedback
                success={update.isSuccess}
                error={update.isError}
                setting="username"
              />
            ) : null}
          </View>
          {profile.data.isGoogleUser ? (
            <View style={styles.field}>
              <View style={styles.avatarSetting}>
                <Text style={[styles.settingLabel, styles.identity]}>
                  {t("accountPage.googleAvatar.title")}
                </Text>
                <Switch
                  accessibilityLabel={t("accountPage.googleAvatar.label")}
                  disabled={update.isPending}
                  onValueChange={(show_google_avatar) =>
                    update.mutate({ show_google_avatar })
                  }
                  style={{ alignSelf: "center" }}
                  value={profile.data.show_google_avatar}
                />
              </View>
              <Text style={styles.label}>
                {t("accountPage.googleAvatar.description")}
              </Text>
              {update.variables?.show_google_avatar !== undefined ? (
                <ProfileUpdateFeedback
                  success={update.isSuccess}
                  error={update.isError}
                  setting="avatar"
                />
              ) : null}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

function ProfileUpdateFeedback({
  success,
  error,
  setting
}: {
  success: boolean;
  error: boolean;
  setting: "username" | "avatar";
}) {
  const { colors } = useThemeColors();
  const styles = createAccountStyles(colors);
  const { t } = useTranslation();
  if (!success && !error) return null;

  return (
    <Text
      accessibilityLiveRegion="polite"
      accessibilityRole={error ? "alert" : undefined}
      style={error ? styles.error : styles.label}
    >
      {error
        ? t(
            setting === "username"
              ? "auth.username.error.description"
              : "auth.avatar.error.description"
          )
        : t(
            setting === "username"
              ? "auth.username.success.description"
              : "auth.avatar.success.description"
          )}
    </Text>
  );
}

export function createAccountStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    keyboardInset: { flex: 1 },
    screen: { backgroundColor: colors.background },
    content: { gap: spacing.lg, padding: spacing.xl },
    accountSections: { gap: spacing.lg },
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      gap: spacing.lg,
      padding: spacing.lg
    },
    profileHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md
    },
    identity: { flex: 1, gap: spacing.xs },
    avatar: { width: 48, height: 48, borderRadius: 24 },
    avatarSetting: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md
    },
    field: { gap: spacing.sm },
    label: { color: colors.textMuted, fontSize: typography.size.caption },
    error: { color: colors.error, fontSize: typography.size.caption },
    input: {
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      color: colors.text,
      fontSize: typography.size.body,
      minHeight: 44,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    saveButton: {
      alignItems: "center",
      backgroundColor: colors.accent,
      borderRadius: radii.md,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm
    },
    saveButtonDisabled: {
      backgroundColor: "transparent",
      borderColor: colors.border,
      borderWidth: 1
    },
    saveText: {
      color: colors.onAccent,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    saveTextDisabled: { color: colors.textMuted },
    settingLabel: { color: colors.text, fontSize: typography.size.body },
    statRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md,
      paddingTop: spacing.md
    },
    divider: {
      borderTopColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth
    },
    statValue: {
      color: colors.text,
      fontSize: typography.size.title - 4,
      fontVariant: ["tabular-nums"],
      fontWeight: typography.weight.bold
    },
    destructiveLink: {
      alignItems: "center",
      justifyContent: "center",
      minHeight: 44
    },
    destructiveText: {
      color: colors.error,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    email: {
      color: colors.text,
      fontSize: typography.size.action,
      fontWeight: typography.weight.bold
    },
    signOutButton: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md
    },
    pressed: { opacity: 0.7 },
    signOutText: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    version: {
      color: colors.textMuted,
      fontSize: typography.size.caption,
      textAlign: "center"
    }
  });
}
