import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { AccountRequired } from "@/account/account-required";
import { SideInset } from "@/layout/side-inset";

// Keep the tab shell behind a modal that was opened from a deep link.
export const unstable_settings = { anchor: "(tabs)" };

export default function AppLayout() {
  const { t } = useTranslation();

  return (
    <Stack
      // The tabs keep their own side inset; a modal over them needs one too,
      // or the iPhone Duo's camera covers the end of its first lines.
      // Every one but sign-in belongs to an account.
      screenLayout={({ route, children }) =>
        route.name === "(tabs)" ? <>{children}</> : (
          <SideInset>
            {route.name === "sign-in" ? children : <AccountRequired area="account">{children}</AccountRequired>}
          </SideInset>
        )
      }
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="account" options={{ headerShown: false, presentation: "modal" }} />
      <Stack.Screen name="sign-in" options={{ headerShown: false, presentation: "modal" }} />
      <Stack.Screen name="hydrometer-readings" options={{ title: t("mobileHydrometers.readings"), presentation: "modal" }} />
      <Stack.Screen
        name="add-entry"
        options={{
          presentation: "modal",
          title: t("mobileBrews.addEntry.title")
        }}
      />
      <Stack.Screen
        name="edit-entry"
        options={{
          presentation: "modal",
          title: t("mobileBrews.editEntry.title")
        }}
      />
      <Stack.Screen
        name="bottling"
        options={{ presentation: "modal", title: t("mobileBrews.bottling.action") }}
      />
      <Stack.Screen
        name="new-brew"
        options={{ presentation: "modal", title: t("brews.new") }}
      />
      <Stack.Screen
        name="brew-settings"
        options={{ presentation: "modal", title: t("mobileBrews.settings.title") }}
      />
      <Stack.Screen
        name="brew-reminders"
        options={{ presentation: "modal", title: t("mobileReminders.title") }}
      />
      <Stack.Screen
        name="nutrient-reminders"
        options={{ presentation: "modal", title: t("mobileReminders.nutrient.title") }}
      />
      <Stack.Screen
        name="brew-qr"
        options={{ presentation: "modal", title: t("brews.qr.title") }}
      />
      <Stack.Screen
        name="scan-brew"
        options={{ presentation: "modal", title: t("mobileBrews.qr.scanTitle") }}
      />
      <Stack.Screen
        name="recipe-snapshot"
        options={{ presentation: "modal", title: t("brews.snapshot.title") }}
      />
      <Stack.Screen
        name="change-stage"
        options={{
          presentation: "modal",
          title: t("mobileBrews.changeStage.title")
        }}
      />
    </Stack>
  );
}
