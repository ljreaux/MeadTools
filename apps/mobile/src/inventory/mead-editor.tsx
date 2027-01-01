import { randomUUID } from "expo-crypto";
import { Fragment, useState } from "react";
import { Switch, View } from "react-native";
import { useTranslation } from "react-i18next";

import type {
  CreateFinishedMeadRequestBody,
  FinishedMeadItem,
  InventoryStorageSource,
  UpdateFinishedMeadRequestBody
} from "@meadtools/api-contract";
import { updateFinishedMeadRequestBodySchema } from "@meadtools/api-contract/inventory";
import { bottleDisplaySizeSchema } from "@meadtools/inventory-domain";

import { Button } from "@/components/button";
import { Form } from "@/components/form";
import { TextField } from "@/components/text-field";
import { CalculatorField } from "@/components/calculator-ui";
import { parseDecimalInput } from "@/outbox/gravity-entry-form";
import { BuilderAmountRow } from "@/recipes/builder-ui";
import { ChoiceMenu, UnitPicker } from "@/recipes/line-menu";

import {
  buildMeadReceipt,
  buildNewMead,
  type BottleDraft
} from "./collection-draft";
import { CollectionSave, useBottleLabel } from "./collection-ui";
import { StorageSourceField } from "./storage-source-field";
import { amountError } from "./stock-fields";
import { useFormGuard } from "@/hooks/use-form-guard";
import { StockCard, StockText, useStockStyles } from "./stock-ui";

export type MeadAction =
  "add" | "details" | "receipt" | "manual_use" | "correction";
const saveLabels = {
  add: "mobileInventory.save.mead",
  receipt: "mobileInventory.save.bottles",
  manual_use: "mobileInventory.save.use",
  correction: "mobileInventory.save.correction",
  details: "mobileInventory.save.details"
} as const satisfies Record<MeadAction, string>;
export type MeadChange =
  CreateFinishedMeadRequestBody | UpdateFinishedMeadRequestBody;

function newBottle(): BottleDraft {
  return { key: randomUUID(), size: "750", unit: "mL", count: "" };
}

function bottleErrors(row: BottleDraft) {
  return {
    size: amountError(row.size, { whole: false, allowZero: false }),
    count: amountError(row.count, { whole: true, allowZero: false })
  };
}

export function MeadEditor({
  action,
  mead,
  busy,
  retryOnly,
  error,
  onSave,
  onCancel
}: {
  action: MeadAction;
  mead?: FinishedMeadItem;
  busy: boolean;
  retryOnly: boolean;
  error: string | null;
  onSave: (input: MeadChange | null) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const label = useBottleLabel();
  const styles = useStockStyles();
  const [snapshot] = useState(mead);
  const [name, setName] = useState(snapshot?.name ?? "");
  const [notes, setNotes] = useState(
    action === "details" ? (snapshot?.notes ?? "") : ""
  );
  const [bottles, setBottles] = useState(() => [newBottle()]);
  const [bottleId, setBottleId] = useState(snapshot?.bottles[0]?.id ?? "");
  const [newSize, setNewSize] = useState(false);
  const [amount, setAmount] = useState(
    action === "correction" ? String(snapshot?.bottles[0]?.quantity ?? 0) : ""
  );
  const [source, setSource] = useState<InventoryStorageSource>();
  const [invalid, setInvalid] = useState(false);
  // Problems show from the first save attempt, and clear as each one is fixed.
  const [checked, setChecked] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const cancel = useFormGuard({
    values: { name, notes, bottles, bottleId, newSize, amount, source },
    ownScreen: action === "add",
    busy,
    onClose: onCancel
  });
  const disabled = busy || retryOnly;
  const selected = snapshot?.bottles.find(({ id }) => id === bottleId);
  const showSizeDraft =
    action === "add" || (action === "receipt" && (newSize || !selected));
  const changeCount =
    action === "receipt" || action === "correction" || action === "manual_use";
  const nameError =
    checked && (action === "add" || action === "details") && !name.trim()
      ? t("mobileInventory.fieldErrors.name")
      : null;
  const amountIssue = changeCount
    ? amountError(amount, { whole: true, allowZero: action === "correction" })
    : null;
  const amountProblem =
    checked && amountIssue
      ? t(`mobileInventory.fieldErrors.${amountIssue}`)
      : null;
  const countLabel = t(
    action === "correction" ? "inventory.meads.onHand" : "inventory.quantity"
  );

  function submit() {
    if (retryOnly) {
      onSave(null);
      return;
    }
    setChecked(true);
    setAttempt((count) => count + 1);
    const operationId = randomUUID();
    let input: MeadChange | null = null;
    if (action === "add") {
      input = buildNewMead(operationId, name, notes, bottles);
    } else if (snapshot && action === "receipt") {
      input = buildMeadReceipt(
        operationId,
        snapshot.revision,
        amount,
        notes,
        showSizeDraft ? bottles[0] : selected!
      );
    } else if (snapshot) {
      const parsed = updateFinishedMeadRequestBodySchema.safeParse({
        action,
        operation_id: operationId,
        expected_revision: snapshot.revision,
        ...(action === "details"
          ? { name, notes: notes.trim() || null }
          : {
              size_liters: selected?.size_liters,
              quantity: parseDecimalInput(amount),
              note: notes.trim() || null,
              ...(source === undefined ? {} : { storage_source: source })
            })
      });
      if (parsed.success) input = parsed.data;
    }
    // Marked fields explain themselves; this is for anything else.
    const marked =
      ((action === "add" || action === "details") && !name.trim()) ||
      amountIssue !== null ||
      (showSizeDraft &&
        bottles.some(
          (row) =>
            bottleErrors(row).size ||
            (action === "add" && bottleErrors(row).count)
        ));
    setInvalid(!input && !marked);
    if (input) onSave(input);
  }

  function patchBottle(key: string, patch: Partial<BottleDraft>) {
    setBottles((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row))
    );
  }

  return (
    <Form attempt={attempt}>
      {action !== "add" ? (
        <StockText kind="heading">
          {t(`inventory.meads.actions.${action}`)}
        </StockText>
      ) : null}
      {action === "add" || action === "details" ? (
        <CalculatorField label={t("inventory.name")} warning={nameError}>
          <TextField
            invalid={nameError !== null}
            accessibilityLabel={t("inventory.name")}
            value={name}
            onChangeText={setName}
            maxLength={200}
            editable={!disabled}
          />
        </CalculatorField>
      ) : null}
      {action === "receipt" && Boolean(snapshot?.bottles.length) ? (
        <View style={styles.row}>
          <StockText>{t("mobileInventory.newBottleSize")}</StockText>
          <Switch
            accessibilityLabel={t("mobileInventory.newBottleSize")}
            style={{ alignSelf: "center" }}
            value={newSize}
            onValueChange={setNewSize}
            disabled={disabled}
          />
        </View>
      ) : null}
      {changeCount && !showSizeDraft && snapshot?.bottles.length ? (
        <CalculatorField label={t("inventory.meads.bottleSize")}>
          <ChoiceMenu
            label={t("inventory.meads.bottleSize")}
            options={snapshot.bottles.map(({ id }) => id)}
            value={bottleId}
            onChange={(id) => {
              if (disabled) return;
              setBottleId(id);
              setSource(undefined);
              if (action === "correction")
                setAmount(
                  String(
                    snapshot.bottles.find((row) => row.id === id)?.quantity ?? 0
                  )
                );
            }}
            optionLabel={(id) => {
              const bottle = snapshot.bottles.find((row) => row.id === id)!;
              return `${label(bottle)} · ${t("inventory.meads.remaining", { count: bottle.quantity })}`;
            }}
          />
        </CalculatorField>
      ) : null}
      {showSizeDraft
        ? bottles.map((row, index) => {
            const problems = checked ? bottleErrors(row) : null;
            const sizeError = problems?.size
              ? t(`mobileInventory.fieldErrors.${problems.size}`)
              : null;
            const countError =
              action === "add" && problems?.count
                ? t(`mobileInventory.fieldErrors.${problems.count}`)
                : null;
            const fields = (
              <>
                <CalculatorField
                  label={t("inventory.meads.capacity")}
                  warning={sizeError}
                >
                  <BuilderAmountRow
                    field={
                      <TextField
                        accessibilityLabel={t("inventory.meads.capacity")}
                        value={row.size}
                        invalid={sizeError !== null}
                        onChangeText={(size) => patchBottle(row.key, { size })}
                        inputMode="decimal"
                        editable={!disabled}
                      />
                    }
                    unit={
                      <UnitPicker
                        label={t("inventory.meads.capacityUnit")}
                        options={bottleDisplaySizeSchema.shape.unit.options}
                        value={row.unit}
                        onChange={(unit) => {
                          if (!disabled) patchBottle(row.key, { unit });
                        }}
                        optionLabel={(unit) => t(`inventory.units.${unit}`)}
                      />
                    }
                  />
                </CalculatorField>
                {action === "add" ? (
                  <CalculatorField
                    label={t("inventory.meads.onHand")}
                    warning={countError}
                  >
                    <TextField
                      accessibilityLabel={t("inventory.meads.onHand")}
                      value={row.count}
                      invalid={countError !== null}
                      onChangeText={(count) => patchBottle(row.key, { count })}
                      inputMode="numeric"
                      editable={!disabled}
                    />
                  </CalculatorField>
                ) : null}
              </>
            );
            return bottles.length === 1 ? (
              <Fragment key={row.key}>{fields}</Fragment>
            ) : (
              <StockCard key={row.key}>
                <StockText kind="heading">
                  {t("mobileInventory.bottleSizeNumber", { number: index + 1 })}
                </StockText>
                {fields}
                <Button
                  label={t("inventory.meads.removeSizeNamed", {
                    index: index + 1
                  })}
                  disabled={disabled}
                  destructive
                  onPress={() =>
                    setBottles((current) =>
                      current.filter(({ key }) => key !== row.key)
                    )
                  }
                />
              </StockCard>
            );
          })
        : null}
      {action === "add" ? (
        <Button
          label={t("inventory.meads.addSize")}
          onPress={() => {
            // The new size starts unmarked.
            setChecked(false);
            setBottles((current) => [...current, newBottle()]);
          }}
          disabled={disabled || bottles.length >= 50}
        />
      ) : null}
      {changeCount ? (
        <CalculatorField
          label={countLabel}
          warning={amountProblem}
          hint={t(
            action === "correction"
              ? "inventory.correctionHelp"
              : "inventory.meads.countHelp"
          )}
        >
          <TextField
            invalid={amountProblem !== null}
            accessibilityLabel={countLabel}
            value={amount}
            onChangeText={setAmount}
            inputMode="numeric"
            editable={!disabled}
          />
        </CalculatorField>
      ) : null}
      {action === "manual_use" && selected ? (
        <StorageSourceField
          stockId={selected.id}
          value={source}
          onChange={setSource}
          disabled={disabled}
        />
      ) : null}
      <CalculatorField label={t("inventory.notes")}>
        <TextField
          accessibilityLabel={t("inventory.notes")}
          value={notes}
          onChangeText={setNotes}
          maxLength={5000}
          editable={!disabled}
          multiline
        />
      </CalculatorField>
      <CollectionSave
        busy={busy}
        retryOnly={retryOnly}
        error={
          invalid
            ? t(
                action === "add"
                  ? "inventory.meads.invalidCreate"
                  : action === "details"
                    ? "inventory.meads.invalidName"
                    : "inventory.meads.invalid"
              )
            : error
        }
        label={saveLabels[action]}
        onSave={submit}
        onCancel={cancel}
      />
    </Form>
  );
}
