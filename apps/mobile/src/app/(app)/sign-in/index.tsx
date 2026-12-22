import { useMutation } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Linking,
  ScrollView,
  Text,
  TextInput,
  View
} from "react-native";
import { useTranslation } from "react-i18next";

import { MeadToolsApiError } from "@meadtools/api-client";
import { spacing } from "@meadtools/design-tokens";

import { CalculatorField } from "@/components/calculator-ui";
import { Pressable } from "@/components/pressable";
import { useSession } from "@/providers/app-providers";
import { AppleSignInButton } from "@/components/apple-sign-in-button";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { localizedWebPageUrl } from "@/config/api";
import { isGoogleAuthConfigured } from "@/config/google-auth";
import { useThemeColors } from "@/hooks/useThemeColors";
import { KeyboardInsetView } from "@/layout/keyboard-inset";
import { createAuthStyles } from "@/auth/auth-styles";
import { useScrollContentWidth } from "@/layout/use-content-width";

export default function SignInScreen() {
  const contentWidth = useScrollContentWidth("readable", spacing.xl);
  const { colors } = useThemeColors();

  const styles = createAuthStyles(colors);

  const { t, i18n } = useTranslation();
  const { signIn } = useSession();
  // Sign-up sends people back here with the email they tried.
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? "");
  // A new email from sign-up replaces the field; adjusted during render, not
  // in an effect, so the screen doesn't render twice.
  const [emailParam, setEmailParam] = useState(params.email);
  if (params.email !== emailParam) {
    setEmailParam(params.email);
    if (params.email) setEmail(params.email);
  }
  const [password, setPassword] = useState("");
  const signInMutation = useMutation({
    mutationFn: signIn
  });
  const canSubmit =
    email.trim().length > 0 && password.length > 0 && !signInMutation.isPending;
  const errorMessage =
    signInMutation.error instanceof MeadToolsApiError &&
    signInMutation.error.status === 401
      ? t("auth.login.error")
      : t("error");
  const googleAuthConfigured = isGoogleAuthConfigured();

  function openWebPage(path: string) {
    void Linking.openURL(localizedWebPageUrl(path, i18n.language)).catch(() => {
      Alert.alert(t("mobileAuth.linkError"));
    });
  }

  function handleSignIn() {
    if (!canSubmit) {
      return;
    }

    signInMutation.mutate({
      email: email.trim(),
      password
    });
  }

  return (
    <KeyboardInsetView style={styles.screen}>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        onLayout={contentWidth.onLayout}
        contentContainerStyle={[styles.content, contentWidth.style]}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={styles.screen}
      >
        <View style={styles.glow} />
        <View style={styles.form}>
          <Image
            accessibilityLabel="MeadTools"
            source={require("@/assets/images/meadtools-logo.png")}
            style={styles.mark}
          />
          <Text accessibilityRole="header" selectable style={styles.heading}>
            {t("mobileGuest.signIn")}
          </Text>
          <CalculatorField label={t("accountPage.email")}>
            <TextInput
              accessibilityLabel={t("accountPage.email")}
              autoCapitalize="none"
              autoComplete="email"
              inputMode="email"
              onChangeText={setEmail}
              style={styles.input}
              textContentType="emailAddress"
              value={email}
            />
          </CalculatorField>
          <CalculatorField label={t("accountPage.password")}>
            <TextInput
              accessibilityLabel={t("accountPage.password")}
              autoCapitalize="none"
              autoComplete="current-password"
              onChangeText={setPassword}
              onSubmitEditing={handleSignIn}
              secureTextEntry
              style={styles.input}
              textContentType="password"
              value={password}
            />
          </CalculatorField>
          {signInMutation.isError ? (
            <Text accessibilityRole="alert" selectable style={styles.error}>
              {errorMessage}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={!canSubmit}
            onPress={handleSignIn}
            style={({ pressed }) => [
              styles.button,
              !canSubmit && styles.buttonDisabled,
              pressed && canSubmit && styles.buttonPressed
            ]}
          >
            {signInMutation.isPending ? (
              <ActivityIndicator color={colors.onAccent} />
            ) : (
              <Text style={styles.buttonText}>{t("mobileGuest.signIn")}</Text>
            )}
          </Pressable>
          {/* Sign in with Apple is iOS only; Google needs its client ids. */}
          {googleAuthConfigured || Platform.OS === "ios" ? (
            <>
              <Text selectable style={styles.dividerLabel}>
                {t("accountPage.or")}
              </Text>
              <AppleSignInButton />
              {googleAuthConfigured ? <GoogleSignInButton /> : null}
            </>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/sign-in/sign-up", params: email.trim() ? { email: email.trim() } : {} })}
            style={({ pressed }) => [styles.secondaryButton, pressed && styles.buttonPressed]}
          >
            <Text style={styles.secondaryButtonText}>{t("mobileAuth.createAccount")}</Text>
          </Pressable>
          <View style={styles.links}>
            <Pressable
              accessibilityRole="link"
              hitSlop={8}
              onPress={() => openWebPage("/reset")}
              style={({ pressed }) => pressed && styles.buttonPressed}
            >
              <Text style={styles.link}>
                {t("accountPage.buttonMessage.forgotPassword")}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="link"
              hitSlop={8}
              onPress={() => openWebPage("/privacy-policy")}
              style={({ pressed }) => pressed && styles.buttonPressed}
            >
              <Text style={styles.link}>{t("mobileAuth.privacyPolicy")}</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardInsetView>
  );
}
