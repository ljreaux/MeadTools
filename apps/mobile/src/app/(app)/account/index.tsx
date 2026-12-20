import Constants from "expo-constants";
import * as Updates from "expo-updates";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import { AccountScrollScreen, AccountSummary, createAccountStyles } from "@/account/account-sections";
import { Pressable } from "@/components/pressable";
import { runningUpdateLabel } from "@/config/app-update";
import { useThemeColors } from "@/hooks/useThemeColors";
import { StockCard, StockLinkRow } from "@/inventory/stock-ui";
import { useSession } from "@/providers/app-providers";

/**
 * Account's sections, each on its own screen, then sign out and account
 * deletion. AI chat has its own tab.
 */
export default function AccountScreen() {
  const { colors } = useThemeColors();
  const styles = createAccountStyles(colors);
  const { t } = useTranslation();
  const { session, signOut } = useSession();
  const version = Constants.expoConfig?.version;
  const update = runningUpdateLabel(Updates);

  return (
    <AccountScrollScreen queryKeys={["account-profile"]}>
      {session ? (
        <View key={session.id} style={styles.accountSections}>
          <AccountSummary userId={session.id} email={session.email} />
          <StockCard>
            <StockLinkRow first label={t("mobileAccount.profile")} onPress={() => router.push("/account/profile")} />
            <StockLinkRow label={t("mobileAccount.premiumAndCredits")} onPress={() => router.push("/account/premium")} />
            <StockLinkRow label={t("releaseEmails.title")} onPress={() => router.push("/account/notifications")} />
          </StockCard>
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        onPress={() => void signOut()}
        style={({ pressed }) => [styles.signOutButton, pressed && styles.pressed]}
      >
        <Text style={styles.signOutText}>{t("account.logout")}</Text>
      </Pressable>
      {session ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/account/delete")}
          style={({ pressed }) => [styles.destructiveLink, pressed && styles.pressed]}
        >
          <Text style={styles.destructiveText}>{t("mobileAccount.deleteAccount")}</Text>
        </Pressable>
      ) : null}
      {version ? (
        <Text style={styles.version}>
          {update
            ? t("mobileNav.versionWithUpdate", { version, update })
            : t("mobileNav.version", { version })}
        </Text>
      ) : null}
    </AccountScrollScreen>
  );
}
