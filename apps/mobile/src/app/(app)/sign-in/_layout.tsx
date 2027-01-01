import { router, Stack, useNavigation } from "expo-router";
import { useEffect } from "react";
import { Text } from "react-native";
import { useTranslation } from "react-i18next";

import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useSession } from "@/providers/app-providers";

// Creating an account keeps sign-in behind it.
export const unstable_settings = { anchor: "index" };

/**
 * Sign-in and sign-up open as a sheet over any screen. Whichever way an
 * account signs in, the sheet closes back to that screen.
 */
export default function SignInLayout() {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const { session } = useSession();
  const signedIn = session !== null;
  // The app's own stack, so going back closes the whole sheet.
  const navigation = useNavigation();

  useEffect(() => {
    if (!signedIn) return;
    if (navigation.canGoBack()) navigation.goBack();
    else router.replace("/");
  }, [navigation, signedIn]);

  return (
    <Stack>
      <Stack.Screen
        name="index"
        options={{
          title: t("mobileGuest.signIn"),
          headerLeft: () => (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => navigation.goBack()}
              style={{
                justifyContent: "center",
                minHeight: 44,
                paddingHorizontal: 8
              }}
            >
              <Text style={{ color: colors.text, fontSize: 17 }}>
                {t("cancel")}
              </Text>
            </Pressable>
          )
        }}
      />
      <Stack.Screen
        name="sign-up"
        options={{
          title: t("mobileAuth.createAccount"),
          headerBackButtonDisplayMode: "minimal"
        }}
      />
    </Stack>
  );
}
