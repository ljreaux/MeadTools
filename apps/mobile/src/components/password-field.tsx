import { useState, type ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";

import { AppSymbol } from "@/components/app-symbol";
import { Pressable } from "@/components/pressable";
import { TextField } from "@/components/text-field";
import { useThemeColors } from "@/hooks/useThemeColors";

const BUTTON = 52;

/** A password with a button to show what was typed. */
export function PasswordField(
  props: Omit<ComponentProps<typeof TextField>, "secureTextEntry" | "style">
) {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const [shown, setShown] = useState(false);
  return (
    <View>
      <TextField
        {...props}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry={!shown}
        style={styles.input}
      />
      <Pressable
        accessibilityLabel={t(
          shown ? "mobileAuth.hidePassword" : "mobileAuth.showPassword"
        )}
        accessibilityRole="button"
        onPress={() => setShown((current) => !current)}
        style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
      >
        <AppSymbol
          name={
            shown
              ? { ios: "eye.slash", android: "visibility_off" }
              : { ios: "eye", android: "visibility" }
          }
          size={20}
          tintColor={colors.textMuted}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  input: { paddingRight: BUTTON },
  toggle: {
    alignItems: "center",
    bottom: 0,
    justifyContent: "center",
    position: "absolute",
    right: 0,
    top: 0,
    width: BUTTON
  },
  pressed: { opacity: 0.5 }
});
