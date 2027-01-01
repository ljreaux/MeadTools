import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import {
  hydrometerBrewName,
  searchHydrometerChoices,
  type HydrometerChoice
} from "@meadtools/brew-domain/hydrometer-lifecycle";
import { radii, spacing, typography } from "@meadtools/design-tokens";
import { Button } from "@/components/button";
import { FormActions } from "@/components/form";
import { TextField } from "@/components/text-field";
import { CalculatorField, CalculatorScreen } from "@/components/calculator-ui";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useScrollContentWidth } from "@/layout/use-content-width";

/** The same button as inventory's, so every hydrometer page matches. */
export { Button as HydrometerActionButton };

export function HydrometerNotice({
  failure,
  offline
}: {
  failure: "offline" | "session" | "changed" | "failed" | null;
  offline?: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  if (!failure && !offline) return null;
  return (
    <Text
      accessibilityLiveRegion="polite"
      style={{ color: failure ? colors.error : colors.textMuted }}
    >
      {t(`mobileHydrometers.lifecycle.errors.${failure ?? "offline"}`)}
    </Text>
  );
}

export function HydrometerChoiceSheet({
  title,
  choices,
  loading,
  error,
  onChoose,
  onClose,
  onRetry
}: {
  title: string;
  choices: readonly HydrometerChoice[];
  loading?: boolean;
  error?: boolean;
  onChoose: (id: string) => void;
  onClose: () => void;
  onRetry: () => void;
}) {
  const contentWidth = useScrollContentWidth("readable", spacing.xl);
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const [search, setSearch] = useState("");
  const filtered = useMemo(
    () => searchHydrometerChoices(choices, search),
    [choices, search]
  );
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <FlatList
          data={error ? [] : filtered}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onLayout={contentWidth.onLayout}
          contentContainerStyle={[styles.content, contentWidth.style]}
          ListHeaderComponent={
            <View style={styles.section}>
              <View style={styles.sheetHeading}>
                <Text
                  accessibilityRole="header"
                  style={[
                    styles.title,
                    styles.sheetTitle,
                    { color: colors.text }
                  ]}
                >
                  {title}
                </Text>
                <Button label={t("cancel")} onPress={onClose} />
              </View>
              <TextField
                accessibilityLabel={t("searchLabel")}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder={t("searchLabel")}
                value={search}
                onChangeText={setSearch}
              />
              {loading ? <ActivityIndicator color={colors.accent} /> : null}
            </View>
          }
          ListEmptyComponent={
            !loading ? (
              <View style={styles.section}>
                <Text style={{ color: colors.textMuted }}>
                  {t(
                    error
                      ? "mobileHydrometers.errorBody"
                      : "mobileHydrometers.lifecycle.noChoices"
                  )}
                </Text>
                {error ? (
                  <Button
                    label={t("mobileHydrometers.refresh")}
                    onPress={onRetry}
                  />
                ) : null}
              </View>
            ) : null
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: item.disabled }}
              disabled={item.disabled}
              onPress={() => onChoose(item.id)}
              style={({ pressed }) => [
                styles.choice,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: item.disabled || pressed ? 0.5 : 1
                }
              ]}
            >
              <Text style={[styles.label, { color: colors.text }]}>
                {item.name}
              </Text>
              {item.description ? (
                <Text style={{ color: colors.textMuted }}>
                  {item.description}
                </Text>
              ) : null}
            </Pressable>
          )}
        />
      </SafeAreaView>
    </Modal>
  );
}

export function HydrometerNameSheet({
  title,
  initialName = "",
  busy,
  online,
  failure,
  onSubmit,
  onClose
}: {
  title: string;
  initialName?: string;
  busy: boolean;
  online: boolean;
  failure: "offline" | "session" | "changed" | "failed" | null;
  onSubmit: (name: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const [name, setName] = useState(initialName);
  const validName = hydrometerBrewName(name);
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <CalculatorScreen>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: colors.text }]}
          >
            {title}
          </Text>
          <CalculatorField
            label={t("mobileHydrometers.lifecycle.brewName")}
            hint={
              validName
                ? undefined
                : t("mobileHydrometers.lifecycle.nameRequired")
            }
          >
            <TextField
              accessibilityLabel={t("mobileHydrometers.lifecycle.brewName")}
              editable={!busy}
              autoCorrect={false}
              returnKeyType="done"
              value={name}
              onChangeText={setName}
              onSubmitEditing={() => {
                if (validName && !busy && online) onSubmit(validName);
              }}
            />
          </CalculatorField>
          <HydrometerNotice failure={failure} offline={!online} />
          <FormActions
            label={t(busy ? "saving" : "save")}
            busy={busy}
            disabled={!online || !validName}
            onCancel={onClose}
            onSave={() => {
              if (validName) onSubmit(validName);
            }}
          />
        </CalculatorScreen>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.xl, gap: spacing.md },
  section: { gap: spacing.md },
  sheetHeading: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  sheetTitle: { flexGrow: 1, flexShrink: 1 },
  title: {
    fontSize: typography.size.title,
    fontWeight: typography.weight.bold
  },
  label: { fontSize: typography.size.body, fontWeight: typography.weight.bold },
  choice: {
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.lg,
    minHeight: 52,
    gap: spacing.sm
  }
});
