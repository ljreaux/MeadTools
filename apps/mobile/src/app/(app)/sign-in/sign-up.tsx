import { useMutation } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Linking, ScrollView, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import { MeadToolsApiError } from "@meadtools/api-client";
import { spacing } from "@meadtools/design-tokens";

import { isConnectionError } from "@/api/errors";
import { PasswordField } from "@/components/password-field";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/button";
import { createAuthStyles } from "@/auth/auth-styles";
import { CalculatorField } from "@/components/calculator-ui";
import { Pressable } from "@/components/pressable";
import { localizedWebPageUrl } from "@/config/api";
import { useThemeColors } from "@/hooks/useThemeColors";
import { KeyboardInsetView } from "@/layout/keyboard-inset";
import { useScrollContentWidth } from "@/layout/use-content-width";
import { useSession } from "@/providers/app-providers";

/** The register route's answer when an account already uses the email. */
const EMAIL_TAKEN = "A user by that email already exists";

/**
 * Creates a password account and signs it in. The web's register route
 * checks only that email and password are present, so this screen does the
 * same; the public username is optional and can be set later in Account.
 */
export default function SignUpScreen() {
  const contentWidth = useScrollContentWidth("readable", spacing.xl);
  const { colors } = useThemeColors();
  const styles = createAuthStyles(colors);
  const { t, i18n } = useTranslation();
  const { register } = useSession();
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? "");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const signUp = useMutation({ mutationFn: register });
  const emailTaken =
    signUp.error instanceof MeadToolsApiError &&
    signUp.error.status === 400 &&
    (signUp.error.body as { error?: unknown } | null)?.error === EMAIL_TAKEN;
  const canSubmit =
    email.trim().length > 0 && password.length > 0 && !signUp.isPending;

  function openWebPage(path: string) {
    void Linking.openURL(localizedWebPageUrl(path, i18n.language)).catch(() => {
      Alert.alert(t("mobileAuth.linkError"));
    });
  }

  function handleSignUp() {
    if (!canSubmit) return;
    signUp.mutate({
      email: email.trim(),
      password,
      ...(username.trim() ? { public_username: username.trim() } : {})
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
        <View style={styles.form}>
          <Text accessibilityRole="header" selectable style={styles.heading}>
            {t("mobileAuth.signUpTitle")}
          </Text>
          <CalculatorField label={t("accountPage.email")}>
            <TextField
              accessibilityLabel={t("accountPage.email")}
              autoCapitalize="none"
              autoComplete="email"
              inputMode="email"
              onChangeText={(value) => {
                setEmail(value);
                if (signUp.isError) signUp.reset();
              }}
              textContentType="emailAddress"
              value={email}
            />
          </CalculatorField>
          <CalculatorField
            label={t("mobileAuth.usernameOptional")}
            hint={t("mobileAuth.usernameHint")}
          >
            <TextField
              accessibilityHint={t("mobileAuth.usernameHint")}
              accessibilityLabel={t("mobileAuth.usernameOptional")}
              autoCapitalize="none"
              autoComplete="username-new"
              maxLength={50}
              onChangeText={setUsername}
              textContentType="username"
              value={username}
            />
          </CalculatorField>
          <CalculatorField label={t("accountPage.password")}>
            <PasswordField
              accessibilityLabel={t("accountPage.password")}
              autoComplete="new-password"
              onChangeText={setPassword}
              onSubmitEditing={handleSignUp}
              textContentType="newPassword"
              value={password}
            />
          </CalculatorField>
          {emailTaken ? (
            <View style={styles.notice}>
              <Text accessibilityRole="alert" selectable style={styles.error}>
                {t("mobileAuth.emailTaken")}
              </Text>
              <Button
                label={t("mobileAuth.signInInstead")}
                onPress={() =>
                  router.dismissTo({
                    pathname: "/sign-in",
                    params: { email: email.trim() }
                  })
                }
              />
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
            </View>
          ) : signUp.isError ? (
            <Text accessibilityRole="alert" selectable style={styles.error}>
              {t(
                isConnectionError(signUp.error)
                  ? "mobileAuth.offline"
                  : "auth.registration.error"
              )}
            </Text>
          ) : null}
          <Button
            busy={signUp.isPending}
            disabled={!canSubmit}
            label={t("mobileAuth.signUp")}
            onPress={handleSignUp}
            primary
          />
          <Text style={styles.dividerLabel}>{t("mobileAuth.agreement")}</Text>
          <View style={styles.links}>
            <Pressable
              accessibilityRole="link"
              hitSlop={8}
              onPress={() => openWebPage("/terms-of-service")}
              style={({ pressed }) => pressed && styles.buttonPressed}
            >
              <Text style={styles.link}>{t("mobileAuth.termsOfService")}</Text>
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
