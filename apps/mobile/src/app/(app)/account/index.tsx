import Constants from "expo-constants";
import { openURL } from "expo-linking";
import { router } from "expo-router";
import { Alert, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import { AccountScrollScreen, AccountSummary, createAccountStyles } from "@/account/account-sections";
import { Pressable } from "@/components/pressable";
import { webPageUrl } from "@/config/api";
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

  function requestAccountDeletion() {
    Alert.alert(
      t("mobileAccount.deletionRequest"),
      t("mobileAccount.deletionRequestDescription"),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("mobileAccount.deletionRequestOpen"),
          onPress: () => {
            void openURL(webPageUrl("/account-deletion")).catch(() => {
              Alert.alert(t("mobileAccount.deletionRequestOpenError"));
            });
          }
        }
      ]
    );
  }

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
          onPress={requestAccountDeletion}
          style={({ pressed }) => [styles.destructiveLink, pressed && styles.pressed]}
        >
          <Text style={styles.destructiveText}>{t("mobileAccount.deletionRequest")}</Text>
        </Pressable>
      ) : null}
      {version ? (
        <Text style={styles.version}>{t("mobileNav.version", { version })}</Text>
      ) : null}
    </AccountScrollScreen>
  );
}
