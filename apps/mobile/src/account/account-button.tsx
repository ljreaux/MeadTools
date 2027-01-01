import { Image } from "expo-image";
import { router } from "expo-router";
import { StyleSheet } from "react-native";
import { useTranslation } from "react-i18next";

import { AppSymbol } from "@/components/app-symbol";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useSession } from "@/providers/app-providers";

import { openSignIn } from "./account-required";
import { accountAvatarUrl, useAccountProfile } from "./account-sections";

/**
 * Opens Account as a sheet. Shown in each tab's header (and above the list on
 * split windows), since Account gave its tab to AI chat: Android shows at
 * most five tabs. Without an account it opens sign-in.
 */
export function AccountButton() {
  const { session } = useSession();
  return session ? (
    <SignedInAccountButton userId={session.id} />
  ) : (
    <SignInButton />
  );
}

function SignInButton() {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  return (
    <Pressable
      accessibilityLabel={t("mobileGuest.signIn")}
      accessibilityRole="button"
      hitSlop={8}
      onPress={openSignIn}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <AppSymbol
        name={{ ios: "person.crop.circle", android: "account_circle" }}
        size={26}
        tintColor={colors.text}
      />
    </Pressable>
  );
}

function SignedInAccountButton({ userId }: { userId: number }) {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const avatarUrl = accountAvatarUrl(useAccountProfile(userId).data);

  return (
    <Pressable
      accessibilityLabel={t("mobileNav.account")}
      accessibilityRole="button"
      hitSlop={8}
      onPress={() => router.push("/account")}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      {avatarUrl ? (
        <Image
          accessibilityIgnoresInvertColors
          source={avatarUrl}
          style={styles.avatar}
        />
      ) : (
        <AppSymbol
          name={{ ios: "person.crop.circle", android: "account_circle" }}
          size={26}
          tintColor={colors.text}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    minWidth: 44
  },
  pressed: { opacity: 0.6 },
  avatar: { borderRadius: 14, height: 28, width: 28 }
});
