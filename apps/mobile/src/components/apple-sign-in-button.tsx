import { useMutation } from "@tanstack/react-query";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import { useEffect, useState } from "react";
import { Alert, Platform, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import { MeadToolsApiError } from "@meadtools/api-client";
import { radii, spacing, typography } from "@meadtools/design-tokens";

import { appleSignInErrorKey } from "@/auth/apple-errors";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useSession } from "@/providers/app-providers";

type AppleSignIn = {
  identityToken: string;
  authorizationCode?: string;
  nonce: string;
  createAccount?: boolean;
};

/**
 * Sign in with Apple, on iOS only. The app makes a random nonce for each
 * attempt and gives Apple its SHA-256, so the server can check the identity
 * token was issued for this attempt. Shown only where Apple supports it.
 */
export function AppleSignInButton() {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { signInWithApple } = useSession();
  const [available, setAvailable] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const signIn = useMutation({
    mutationFn: (input: AppleSignIn) => signInWithApple(input)
  });

  useEffect(() => {
    if (Platform.OS !== "ios") return;
    void AppleAuthentication.isAvailableAsync().then(setAvailable, () =>
      setAvailable(false)
    );
  }, []);

  if (!available) return null;

  /** Asks before creating an account; the same Apple token is sent again. */
  function offerAccount(input: AppleSignIn, email: string) {
    Alert.alert(
      t("mobileAuth.googleCreateTitle"),
      t("mobileAuth.appleCreateMessage", { email }),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("mobileAuth.googleCreateAction"),
          onPress: () => {
            signIn
              .mutateAsync({ ...input, createAccount: true })
              .catch((error: unknown) => {
                setFailure(t(appleSignInErrorKey(error)));
              });
          }
        }
      ]
    );
  }

  async function handleAppleSignIn() {
    setFailure(null);
    signIn.reset();
    const nonce = `${Crypto.randomUUID()}${Crypto.randomUUID()}`;
    const hashedNonce = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      nonce
    );

    let credential: AppleAuthentication.AppleAuthenticationCredential;
    try {
      credential = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
        nonce: hashedNonce
      });
    } catch (error) {
      if ((error as { code?: string }).code === "ERR_REQUEST_CANCELED") return;
      throw error;
    }
    if (!credential.identityToken)
      throw new Error("Apple did not return an identity token");

    const input: AppleSignIn = {
      identityToken: credential.identityToken,
      ...(credential.authorizationCode
        ? { authorizationCode: credential.authorizationCode }
        : {}),
      nonce
    };
    try {
      await signIn.mutateAsync(input);
    } catch (error) {
      // 404 means no account matches; the server names the Apple address.
      if (error instanceof MeadToolsApiError && error.status === 404) {
        const email = (error.body as { email?: unknown } | null)?.email;
        if (typeof email === "string") {
          offerAccount(input, email);
          return;
        }
      }
      throw error;
    }
  }

  return (
    <View style={styles.container}>
      <AppleAuthentication.AppleAuthenticationButton
        buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
        buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
        cornerRadius={radii.lg}
        onPress={() => {
          if (signIn.isPending) return;
          void handleAppleSignIn().catch((error: unknown) => {
            // Apple's native codes (ERR_REQUEST_*) only show in development.
            if (__DEV__) console.warn("Sign in with Apple failed", error);
            setFailure(t(appleSignInErrorKey(error)));
          });
        }}
        style={[styles.button, signIn.isPending && styles.pending]}
      />
      {failure ? (
        <Text
          accessibilityRole="alert"
          selectable
          style={[styles.error, { color: colors.error }]}
        >
          {failure}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm
  },
  button: {
    height: 52,
    width: "100%"
  },
  pending: {
    opacity: 0.45
  },
  error: {
    fontSize: typography.size.caption
  }
});
