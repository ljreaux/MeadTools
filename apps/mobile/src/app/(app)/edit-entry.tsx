import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useTranslation } from "react-i18next";

import { MeadToolsApiError } from "@meadtools/api-client";
import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";

import { Button } from "@/components/button";
import { FormFields } from "@/components/form-fields";
import { TextField } from "@/components/text-field";
import {
  additionEditUnits,
  buildEntryUpdate,
  canDeleteEntry,
  editKind,
  initialEditFields,
  needsStockReview,
  type EditFields
} from "@/entries/entry-edit";
import {
  CalculatorField,
  Grow,
  InputRow,
  Segmented
} from "@/components/calculator-ui";
import { inventoryErrorCode } from "@/entries/inventory-deduction";
import { useFormGuard } from "@/hooks/use-form-guard";
import { useIsOnline } from "@/hooks/useIsOnline";
import { useCloseScreen } from "@/hooks/use-close-screen";
import { useThemeColors } from "@/hooks/useThemeColors";
import { VOLUME_UNITS } from "@/outbox/entry-forms";
import { useApiClient, useSession } from "@/providers/app-providers";
import { KeyboardAwareScreen } from "@/layout/keyboard-inset";
import { useScrollContentWidth } from "@/layout/use-content-width";
import { BuilderAmountRow } from "@/recipes/builder-ui";
import { UnitPicker } from "@/recipes/line-menu";

/** Server codes that mean the change needs the web's stock review. */
const WEB_REVIEW_CODES = new Set([
  "SELECTION_REQUIRED",
  "RECONCILIATION_REQUIRED",
  "STALE_USAGE",
  "STALE_STOCK"
]);

export default function EditEntryScreen() {
  const contentWidth = useScrollContentWidth("readable", spacing.xl);
  const params = useLocalSearchParams<{ brewId: string; entryId: string }>();
  const brewId = params.brewId ?? "";
  const entryId = params.entryId ?? "";
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const { t, i18n } = useTranslation();
  const apiClient = useApiClient();
  const { session } = useSession();
  const queryClient = useQueryClient();
  const closeScreen = useCloseScreen();
  const online = useIsOnline();

  const brewKey = ["brew", session?.id, brewId];
  const brewQuery = useQuery({
    queryKey: brewKey,
    queryFn: () => apiClient.getBrew(brewId),
    enabled: Boolean(session && brewId)
  });
  const entry = brewQuery.data?.entries.find((item) => item.id === entryId);

  const [fields, setFields] = useState<EditFields | null>(null);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [message, setMessage] = useState<{
    text: string;
    hint?: string;
  } | null>(null);
  const [fieldError, setFieldError] = useState<{
    field: string;
    text: string;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const changed =
    entry &&
    fields &&
    JSON.stringify(fields) !== JSON.stringify(initialEditFields(entry));
  const leave = useFormGuard({
    values: changed ? fields : null,
    ownScreen: true,
    busy: busy !== null,
    onClose: () => router.back()
  });

  if (!entry) {
    return (
      <View style={styles.centered}>
        {brewQuery.isPending ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <Text accessibilityRole="alert" style={styles.body}>
            {t("mobileBrews.editEntry.notFound")}
          </Text>
        )}
      </View>
    );
  }

  const initial = initialEditFields(entry);
  const current = fields ?? initial;
  const kind = editKind(entry);
  const set = (patch: Partial<EditFields>) => {
    setFields({ ...current, ...patch });
    setFieldError(null);
    setMessage(null);
  };

  function describeFailure(error: unknown) {
    const code = inventoryErrorCode(error);
    if (code) {
      return {
        text: t(`inventory.errors.${code}`, {
          defaultValue: t("mobileBrews.editEntry.errors.failed")
        }),
        hint: WEB_REVIEW_CODES.has(code)
          ? t("mobileBrews.editEntry.webReview")
          : undefined
      };
    }
    if (error instanceof MeadToolsApiError && error.status === 404) {
      return { text: t("mobileBrews.editEntry.notFound") };
    }
    return { text: t("mobileBrews.editEntry.errors.failed") };
  }

  async function refreshAndClose(inventory?: { status?: string }) {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: brewKey }),
      queryClient.invalidateQueries({ queryKey: ["brews", session?.id] }),
      queryClient.invalidateQueries({ queryKey: ["inventory", session?.id] })
    ]);
    // Like the web: a tracked entry changed while tracking is unavailable keeps
    // its recorded stock use, and that stock now needs review.
    if (needsStockReview(inventory))
      Alert.alert(t("brewInventory.reconciliation"));
    closeScreen();
  }

  async function save() {
    if (!entry || busy) return;
    const result = buildEntryUpdate(entry, initial, current);
    if (!result.ok) {
      setAttempt((count) => count + 1);
      setFieldError({
        field: result.field,
        text:
          result.field === "name"
            ? t("mobileBrews.addEntry.errors.nameRequired")
            : result.field === "note"
              ? t("mobileBrews.addEntry.errors.textRequired")
              : t(`mobileBrews.editEntry.errors.${result.error}`)
      });
      return;
    }
    if (!result.changed) {
      leave();
      return;
    }
    setBusy("save");
    try {
      const response = await apiClient.updateBrewEntry(
        brewId,
        entryId,
        result.body
      );
      await refreshAndClose(response.inventory);
    } catch (error) {
      setMessage(describeFailure(error));
      setBusy(null);
    }
  }

  function confirmDelete() {
    Alert.alert(
      t("mobileBrews.editEntry.deleteTitle"),
      t("mobileBrews.editEntry.deleteBody"),
      [
        { text: t("mobileBrews.editEntry.deleteKeep"), style: "cancel" },
        {
          text: t("mobileBrews.editEntry.delete"),
          style: "destructive",
          onPress: () => void remove()
        }
      ]
    );
  }

  async function remove() {
    setBusy("delete");
    try {
      const response = await apiClient.deleteBrewEntry(brewId, entryId);
      await refreshAndClose(response.inventory);
    } catch (error) {
      setMessage(describeFailure(error));
      setBusy(null);
    }
  }

  function input(
    label: string,
    value: string,
    onChange: (text: string) => void,
    options: { numeric?: boolean; multiline?: boolean; invalid?: boolean } = {}
  ) {
    return (
      <TextField
        accessibilityLabel={label}
        editable={!busy}
        inputMode={options.numeric ? "decimal" : undefined}
        invalid={options.invalid}
        multiline={options.multiline}
        onChangeText={onChange}
        value={value}
      />
    );
  }

  const unitLabel = (unit: string) =>
    t(`units.${unit}`, { defaultValue: unit });

  const valueError = fieldError?.field === "value" ? fieldError.text : null;
  const valueInput = (label: string) =>
    input(label, current.valueText, (valueText) => set({ valueText }), {
      numeric: true,
      invalid: Boolean(valueError)
    });
  /** The entry's amount with a list of units beside it, as in the inventory forms. */
  const amountField = (label: string, units: readonly string[]) => (
    <CalculatorField label={label} warning={valueError}>
      <BuilderAmountRow
        field={valueInput(label)}
        unit={
          <UnitPicker
            label={t("mobileBrews.addEntry.unitLabel")}
            options={units}
            value={current.unit}
            onChange={(unit) => {
              if (!busy) set({ unit });
            }}
            optionLabel={unitLabel}
          />
        }
      />
    </CalculatorField>
  );
  const date = new Date(entry.datetime);
  const when = Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat(i18n.language, {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(date);

  return (
    <KeyboardAwareScreen style={styles.screen}>
      <ScrollView
        onLayout={contentWidth.onLayout}
        contentContainerStyle={[styles.content, contentWidth.style]}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
      >
        <View>
          <Text style={styles.type}>
            {t(`mobileBrews.timeline.types.${entry.type}`, {
              defaultValue: t("mobileBrews.timeline.activity")
            })}
          </Text>
          {when ? <Text style={styles.hint}>{when}</Text> : null}
        </View>

        {!online ? (
          <Text accessibilityRole="alert" style={styles.banner}>
            {t("mobileBrews.editEntry.offline")}
          </Text>
        ) : null}

        <FormFields attempt={attempt}>
          {kind === "gravity" ? (
            <CalculatorField
              label={t("mobileBrews.addEntry.gravity.readingLabel")}
              hint={t("mobileBrews.editEntry.gravitySg")}
              warning={valueError}
            >
              {valueInput(t("mobileBrews.addEntry.gravity.readingLabel"))}
            </CalculatorField>
          ) : null}

          {kind === "temperature" ? (
            <CalculatorField
              label={t("mobileBrews.addEntry.temperature.label")}
              warning={valueError}
            >
              <InputRow>
                <Grow>
                  {valueInput(t("mobileBrews.addEntry.temperature.label"))}
                </Grow>
                <Segmented
                  label={t("mobileBrews.addEntry.unitLabel")}
                  options={["F", "C"]}
                  value={current.unit}
                  onChange={(unit) => {
                    if (!busy) set({ unit });
                  }}
                  optionLabel={unitLabel}
                />
              </InputRow>
            </CalculatorField>
          ) : null}

          {kind === "ph" ? (
            <CalculatorField
              label={t("mobileBrews.addEntry.ph.label")}
              warning={valueError}
            >
              {valueInput(t("mobileBrews.addEntry.ph.label"))}
            </CalculatorField>
          ) : null}

          {kind === "volume"
            ? amountField(t("mobileBrews.addEntry.volume.label"), VOLUME_UNITS)
            : null}

          {kind === "addition" ? (
            <>
              <CalculatorField
                label={t("mobileBrews.addEntry.addition.nameLabel")}
                warning={fieldError?.field === "name" ? fieldError.text : null}
              >
                {input(
                  t("mobileBrews.addEntry.addition.nameLabel"),
                  current.name,
                  (name) => set({ name }),
                  { invalid: fieldError?.field === "name" }
                )}
              </CalculatorField>
              {amountField(
                t("mobileBrews.addEntry.addition.amountLabel"),
                additionEditUnits(initial.unit)
              )}
            </>
          ) : null}

          {kind === "text" && entry.type === "NOTE" ? (
            <CalculatorField label={t("mobileBrews.addEntry.text.titleLabel")}>
              {input(
                t("mobileBrews.addEntry.text.titleLabel"),
                current.title,
                (title) => set({ title })
              )}
            </CalculatorField>
          ) : null}

          <CalculatorField
            label={
              kind === "text"
                ? t("mobileBrews.addEntry.text.noteLabel")
                : t("mobileBrews.addEntry.noteLabel")
            }
            hint={
              kind === "noteOnly" ? t("mobileBrews.editEntry.noteOnly") : null
            }
            warning={fieldError?.field === "note" ? fieldError.text : null}
          >
            {input(
              t("mobileBrews.addEntry.noteLabel"),
              current.note,
              (note) => set({ note }),
              { multiline: true, invalid: fieldError?.field === "note" }
            )}
          </CalculatorField>
        </FormFields>

        {message ? (
          <View accessibilityLiveRegion="polite" style={styles.messageBox}>
            <Text accessibilityRole="alert" style={styles.error}>
              {message.text}
            </Text>
            {message.hint ? (
              <Text style={styles.hint}>{message.hint}</Text>
            ) : null}
          </View>
        ) : null}

        <Button
          busy={busy === "save"}
          disabled={!online || busy !== null}
          label={t("mobileBrews.editEntry.save")}
          onPress={() => void save()}
          primary
        />

        <Button
          label={t("mobileBrews.editEntry.cancel")}
          onPress={leave}
          plain
        />

        {canDeleteEntry(entry) ? (
          <Button
            busy={busy === "delete"}
            destructive
            disabled={!online || busy !== null}
            label={t("mobileBrews.editEntry.delete")}
            onPress={confirmDelete}
          />
        ) : null}
      </ScrollView>
    </KeyboardAwareScreen>
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { gap: spacing.lg, padding: spacing.xl },
    centered: {
      alignItems: "center",
      flex: 1,
      justifyContent: "center",
      padding: spacing.xl,
      backgroundColor: colors.background
    },
    body: {
      color: colors.text,
      fontSize: typography.size.body,
      textAlign: "center"
    },
    type: {
      color: colors.text,
      fontSize: typography.size.action,
      fontWeight: typography.weight.bold
    },
    banner: {
      borderColor: colors.warning,
      borderRadius: radii.lg,
      borderWidth: 1,
      color: colors.text,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold,
      padding: spacing.md
    },
    hint: { color: colors.textMuted, fontSize: typography.size.caption },
    error: {
      color: colors.error,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold
    },
    messageBox: { gap: spacing.xs }
  });
}
