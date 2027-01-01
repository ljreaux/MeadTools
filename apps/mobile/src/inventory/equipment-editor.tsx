import { randomUUID } from "expo-crypto";
import * as Localization from "expo-localization";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import type {
  CreateEquipmentRequestBody,
  EquipmentItem
} from "@meadtools/api-contract";
import { capacityUnitSchema } from "@meadtools/inventory-domain";

import { Form } from "@/components/form";
import { TextField } from "@/components/text-field";
import { CalculatorField, Segmented } from "@/components/calculator-ui";
import { parseDecimalInput } from "@/outbox/gravity-entry-form";
import { BuilderAmountRow } from "@/recipes/builder-ui";
import { UnitPicker } from "@/recipes/line-menu";

import { CollectionSave } from "./collection-ui";
import { buildEquipmentDetails, type EquipmentDraft } from "./equipment-draft";
import { amountError } from "./stock-fields";
import { useFormGuard } from "@/hooks/use-form-guard";
import { StockText } from "./stock-ui";

const equipmentTypes = ["vessel", "other"] as const;

export function EquipmentEditor({
  item,
  total,
  occupied,
  busy,
  retryOnly,
  error,
  onSave,
  onCancel
}: {
  item?: EquipmentItem;
  total: number;
  occupied: number;
  busy: boolean;
  retryOnly: boolean;
  error: string | null;
  onSave: (input: CreateEquipmentRequestBody | null) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const metric = Localization.getLocales()[0]?.measurementSystem === "metric";
  const common = metric
    ? (["L", "mL"] as const)
    : (["gal", "qt", "L"] as const);
  const units = [
    ...common,
    ...capacityUnitSchema.options.filter(
      (unit) => !common.some((value) => value === unit)
    )
  ];
  const [draft, setDraft] = useState<EquipmentDraft>({
    name: item?.name ?? "",
    type: item?.type ?? "vessel",
    capacity: item?.capacity ? String(item.capacity.value) : "",
    unit: item?.capacity?.unit ?? (metric ? "L" : "gal"),
    notes: item?.notes ?? "",
    quantity: String(total)
  });
  const [invalid, setInvalid] = useState(false);
  // Problems show from the first save attempt, and clear as each one is fixed.
  const [attempt, setAttempt] = useState(0);
  const checked = attempt > 0;
  const cancel = useFormGuard({
    values: draft,
    ownScreen: !item,
    busy,
    onClose: onCancel
  });
  const disabled = busy || retryOnly;
  const quantity = parseDecimalInput(draft.quantity);
  const nameProblem = !draft.name.trim()
    ? t("mobileInventory.fieldErrors.name")
    : null;
  const quantityProblem =
    quantity === null ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 100
      ? t("mobileInventory.fieldErrors.count")
      : quantity < occupied
        ? t("mobileInventory.fieldErrors.countInUse", { count: occupied })
        : null;
  const capacityProblem =
    draft.type === "vessel" &&
    draft.capacity.trim() &&
    amountError(draft.capacity, { whole: false, allowZero: false })
      ? t("mobileInventory.fieldErrors.capacity")
      : null;
  const nameError = checked ? nameProblem : null;
  const quantityError = checked ? quantityProblem : null;
  const capacityError = checked ? capacityProblem : null;

  function submit() {
    if (retryOnly) {
      onSave(null);
      return;
    }
    setAttempt((count) => count + 1);
    const input = buildEquipmentDetails(draft, randomUUID());
    const valid = input !== null && input.quantity >= occupied;
    // The marked fields explain the rest.
    setInvalid(!valid && !nameProblem && !quantityProblem && !capacityProblem);
    if (valid) onSave(input);
  }

  return (
    <Form attempt={attempt}>
      {item ? (
        <StockText kind="heading">{t("equipment.editTitle")}</StockText>
      ) : null}
      <CalculatorField label={t("equipment.name")} warning={nameError}>
        <TextField
          invalid={nameError !== null}
          accessibilityLabel={t("equipment.name")}
          value={draft.name}
          maxLength={200}
          editable={!disabled}
          onChangeText={(name) => setDraft({ ...draft, name })}
        />
      </CalculatorField>
      <CalculatorField
        label={t("equipment.quantityOwned")}
        hint={
          occupied
            ? t("mobileInventory.minimumEquipment", { count: occupied })
            : undefined
        }
        warning={quantityError}
      >
        <TextField
          invalid={quantityError !== null}
          accessibilityLabel={t("equipment.quantityOwned")}
          value={draft.quantity}
          editable={!disabled}
          inputMode="numeric"
          onChangeText={(quantity) => setDraft({ ...draft, quantity })}
        />
      </CalculatorField>
      {occupied ? (
        <StockText>{t("equipment.vessel")}</StockText>
      ) : (
        <CalculatorField label={t("equipment.type")}>
          <Segmented
            label={t("equipment.type")}
            options={equipmentTypes}
            value={draft.type}
            onChange={(type) => {
              if (!disabled) setDraft({ ...draft, type });
            }}
            optionLabel={(type) =>
              t(type === "vessel" ? "equipment.vessel" : "equipment.tool")
            }
          />
        </CalculatorField>
      )}
      {draft.type === "vessel" ? (
        <CalculatorField
          label={t("equipment.capacityOptional")}
          warning={capacityError}
        >
          <BuilderAmountRow
            field={
              <TextField
                accessibilityLabel={t("equipment.capacityOptional")}
                value={draft.capacity}
                inputMode="decimal"
                invalid={capacityError !== null}
                editable={!disabled}
                onChangeText={(capacity) => setDraft({ ...draft, capacity })}
              />
            }
            unit={
              <UnitPicker
                label={t("equipment.unit")}
                options={units}
                value={draft.unit}
                onChange={(unit) => {
                  if (!disabled) setDraft({ ...draft, unit });
                }}
                optionLabel={(unit) => t(`equipment.units.${unit}`)}
              />
            }
          />
        </CalculatorField>
      ) : null}
      <CalculatorField label={t("equipment.notes")}>
        <TextField
          accessibilityLabel={t("equipment.notes")}
          value={draft.notes}
          maxLength={5000}
          multiline
          editable={!disabled}
          onChangeText={(notes) => setDraft({ ...draft, notes })}
        />
      </CalculatorField>
      <CollectionSave
        busy={busy}
        retryOnly={retryOnly}
        label="equipment.save"
        error={invalid ? t("mobileInventory.invalidEquipment") : error}
        onSave={submit}
        onCancel={cancel}
      />
    </Form>
  );
}
