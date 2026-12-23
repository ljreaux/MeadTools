import { useMutation } from "@tanstack/react-query";
import { MeadToolsApiError } from "@meadtools/api-client";
import {
  GoogleOneTapSignIn,
  isCancelledResponse,
  isSuccessResponse
} from "react-native-nitro-google-signin";
import {
  ActivityIndicator,
  Alert,
  Platform,
  StyleSheet,
  Text,
  View
} from "react-native";
import Svg, { Path } from "react-native-svg";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { radii, spacing, typography } from "@meadtools/design-tokens";

import { Pressable } from "@/components/pressable";
import { googleAuthClientIds } from "@/config/google-auth";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useSession } from "@/providers/app-providers";

/**
 * Google's dark sign-in button colors (Google Identity branding guidelines),
 * so it sits beside the black Sign in with Apple button.
 */
const googleDark = {
  fill: "#131314",
  stroke: "#8E918F",
  text: "#E3E3E3"
};

/** Google's standard four-color "G" mark. */
function GoogleLogo() {
  return (
    <Svg accessible={false} height={22} viewBox="0 0 48 48" width={22}>
      <Path
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        fill="#EA4335"
      />
      <Path
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        fill="#4285F4"
      />
      <Path
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        fill="#FBBC05"
      />
      <Path
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        fill="#34A853"
      />
    </Svg>
  );
}

export function GoogleSignInButton() {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { signInWithGoogle } = useSession();
  const [nativeError, setNativeError] = useState(false);
  const {
    error,
    isError,
    isPending,
    reset,
    mutateAsync: exchangeGoogleToken
  } = useMutation({
    mutationFn: ({
      idToken,
      createAccount
    }: {
      idToken: string;
      createAccount?: boolean;
    }) => signInWithGoogle(idToken, { createAccount })
  });

  /** Asks before creating an account for a Google address that has none. */
  function offerAccount(idToken: string, email: string | null) {
    Alert.alert(
      t("mobileAuth.googleCreateTitle"),
      email
        ? t("mobileAuth.googleCreateMessage", { email })
        : t("mobileAuth.googleCreateMessageNoEmail"),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("mobileAuth.googleCreateAction"),
          onPress: () => {
            void exchangeGoogleToken({ idToken, createAccount: true }).catch(
              () => {}
            );
          }
        }
      ]
    );
  }

  async function handleGoogleSignIn() {
    setNativeError(false);
    reset();
    const webClientId = googleAuthClientIds.webClientId;

    if (!webClientId) {
      throw new Error("Google web OAuth client ID is not configured");
    }

    GoogleOneTapSignIn.configure({
      webClientId,
      iosClientId: googleAuthClientIds.iosClientId,
      offlineAccess: false
    });

    if (Platform.OS === "android") {
      await GoogleOneTapSignIn.checkPlayServices();
    }

    const response = await GoogleOneTapSignIn.presentExplicitSignIn();

    if (isCancelledResponse(response)) {
      return;
    }

    if (!isSuccessResponse(response) || !response.data.idToken) {
      throw new Error("Google did not return an ID token");
    }

    const { idToken } = response.data;
    try {
      await exchangeGoogleToken({ idToken });
    } catch (error) {
      // The server answers 404 when no MeadTools account uses the address.
      if (error instanceof MeadToolsApiError && error.status === 404) {
        offerAccount(idToken, response.data.user.email);
        return;
      }
      throw error;
    }
  }

  function startGoogleSignIn() {
    void handleGoogleSignIn().catch(() => {
      setNativeError(true);
    });
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        disabled={isPending}
        onPress={startGoogleSignIn}
        style={({ pressed }) => [
          styles.button,
          isPending && styles.buttonDisabled,
          pressed && !isPending && styles.buttonPressed
        ]}
      >
        {isPending ? (
          <ActivityIndicator color={googleDark.text} />
        ) : (
          <View style={styles.content}>
            <GoogleLogo />
            <Text style={styles.buttonText}>
              {t("auth.googleLogin.action")}
            </Text>
          </View>
        )}
      </Pressable>
      {isError || nativeError ? (
        <Text
          accessibilityRole="alert"
          selectable
          style={[styles.error, { color: colors.error }]}
        >
          {/* The server answers 404 when no MeadTools account uses the address. */}
          {error instanceof MeadToolsApiError && error.status === 404
            ? t("mobileAuth.googleNoAccount")
            : t("auth.googleLogin.error")}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 52,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: googleDark.stroke,
    borderRadius: radii.lg,
    backgroundColor: googleDark.fill,
    paddingHorizontal: 20
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10
  },
  buttonDisabled: {
    opacity: 0.45
  },
  buttonPressed: {
    opacity: 0.8
  },
  buttonText: {
    color: googleDark.text,
    // Matches the native Sign in with Apple label at this height.
    fontSize: 19,
    fontWeight: "500"
  },
  error: {
    fontSize: typography.size.caption,
    paddingTop: spacing.sm
  }
});
