import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

export default function AuthLayout() {
  const { t } = useTranslation();

  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: t("account.login") }} />
      <Stack.Screen
        name="sign-up"
        options={{ title: t("mobileAuth.createAccount"), headerBackButtonDisplayMode: "minimal" }}
      />
    </Stack>
  );
}
