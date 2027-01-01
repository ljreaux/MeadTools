import { router, Stack } from "expo-router";
import { Text } from "react-native";
import { useTranslation } from "react-i18next";

import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";

/** Account opens as a sheet from the account button in each tab's header. */
export default function AccountLayout() {
  const { t } = useTranslation();
  const { colors } = useThemeColors();

  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: "minimal" }}>
      <Stack.Screen
        name="index"
        options={{
          title: t("mobileNav.account"),
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => router.back()}
              style={{ justifyContent: "center", minHeight: 44, paddingHorizontal: 8 }}
            >
              <Text style={{ color: colors.text, fontSize: 17, fontWeight: "600" }}>{t("mobileAccount.done")}</Text>
            </Pressable>
          )
        }}
      />
      <Stack.Screen name="profile" options={{ title: t("mobileAccount.profile") }} />
      <Stack.Screen name="premium" options={{ title: t("mobileAccount.premiumAndCredits") }} />
      <Stack.Screen name="notifications" options={{ title: t("releaseEmails.title") }} />
      <Stack.Screen name="delete" options={{ title: t("mobileAccount.deleteAccount") }} />
    </Stack>
  );
}
