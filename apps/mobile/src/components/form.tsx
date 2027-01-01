import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";

import { spacing } from "@meadtools/design-tokens";

import { Button } from "@/components/button";
import { FormFields } from "@/components/form-fields";

/** A form's fields, evenly spaced. See `FormFields` for `attempt`. */
export function Form({
  children,
  attempt
}: {
  children: ReactNode;
  attempt?: number;
}) {
  return (
    <FormFields attempt={attempt}>
      <View style={styles.form}>{children}</View>
    </FormFields>
  );
}

/** A form's Save and Cancel, one above the other at full width. */
export function FormActions({
  label,
  onSave,
  onCancel,
  cancelLabel,
  busy = false,
  disabled = false
}: {
  label: string;
  onSave: () => void;
  onCancel?: () => void;
  /** For a step whose Cancel goes back rather than discarding, such as a review. */
  cancelLabel?: string;
  busy?: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.actions}>
      <Button
        busy={busy}
        disabled={disabled}
        label={label}
        onPress={onSave}
        primary
      />
      {onCancel ? (
        <Button
          disabled={busy}
          label={cancelLabel ?? t("cancel")}
          onPress={onCancel}
          plain
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  actions: { gap: spacing.xs }
});
