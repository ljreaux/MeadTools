// Crash reporting starts before anything else loads.
import { withCrashReporting } from "@/crash-reporting/sentry";

import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { getLocales, useLocales } from "expo-localization";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { I18nextProvider } from "react-i18next";

import { useThemeColors } from "@/hooks/useThemeColors";
import i18n, { changeToDeviceLanguage, initI18n } from "@/i18n";
import { BrewEntryOutboxProvider } from "@/outbox/entry-outbox-provider";
import { AppProviders, useSession } from "@/providers/app-providers";
import { AppReadyContext } from "@/providers/app-ready";
import { ReminderNotifications } from "@/reminders/reminder-notifications";

function RootNavigator() {
  const { session, status } = useSession();
  const accountId = session?.id ?? null;
  // Leaving an account closes every screen, so nothing it had open stays for
  // the next one. Signing in keeps the open screens.
  const [openFor, setOpenFor] = useState(accountId);
  const leaving = openFor !== null && openFor !== accountId;
  if (openFor === null && accountId !== null) setOpenFor(accountId);
  useEffect(() => {
    if (!leaving) return;
    const reopen = setTimeout(() => setOpenFor(accountId));
    return () => clearTimeout(reopen);
  }, [accountId, leaving]);
  const { colors, resolvedColorScheme } = useThemeColors();
  const baseTheme = resolvedColorScheme === "dark" ? DarkTheme : DefaultTheme;
  // Native headers and tab content follow the MeadTools palette.
  const navigationTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      background: colors.background,
      border: colors.border,
      card: colors.surface,
      notification: colors.error,
      primary: colors.accent,
      text: colors.text
    }
  };

  if (status === "loading") {
    return null;
  }

  return (
    <ThemeProvider value={navigationTheme}>
      <AppReadyContext value={!leaving}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" options={{ animation: "none" }} />
          <Stack.Protected guard={!leaving}>
            <Stack.Screen name="(app)" options={{ animation: "none" }} />
          </Stack.Protected>
        </Stack>
      </AppReadyContext>
      <ReminderNotifications />
      <StatusBar style="auto" />
    </ThemeProvider>
  );
}

function RootLayout() {
  const [i18nReady, setI18nReady] = useState(false);
  const deviceLanguageCode = useLocales()[0]?.languageCode;

  useEffect(() => {
    void initI18n().then(() => {
      setI18nReady(true);
    });
  }, []);

  useEffect(() => {
    if (!i18nReady) return;
    void changeToDeviceLanguage(deviceLanguageCode);
    // Android's per-app language setting doesn't send expo-localization's
    // change event, so read the language again on coming back from Settings.
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active")
        void changeToDeviceLanguage(getLocales()[0]?.languageCode);
    });
    return () => subscription.remove();
  }, [i18nReady, deviceLanguageCode]);

  if (!i18nReady) {
    return null;
  }

  return (
    <I18nextProvider i18n={i18n}>
      <AppProviders>
        <BrewEntryOutboxProvider>
          <RootNavigator />
        </BrewEntryOutboxProvider>
      </AppProviders>
    </I18nextProvider>
  );
}

export default withCrashReporting(RootLayout);
