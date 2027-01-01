import { randomUUID } from "expo-crypto";
import * as Localization from "expo-localization";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";

import type {
  InventoryStockHistoryResponse,
  InventoryStockItem
} from "@meadtools/api-contract";
import {
  compatibleQuantityUnits,
  stockInputSchema
} from "@meadtools/inventory-domain";

import { Form, FormActions } from "@/components/form";
import { TextField } from "@/components/text-field";
import { CalculatorField, Chips } from "@/components/calculator-ui";
import { parseDecimalInput } from "@/outbox/gravity-entry-form";

import { parseStockPrice, type PriceDraft } from "./price-draft";
import { StockPriceFields } from "./price-fields";

import { StorageSourceField } from "./storage-source-field";
import {
  CatalogLink,
  StockCatalogField,
  useStockChoices
} from "./stock-catalog-field";
import {
  buildStockCommand,
  type StockAction,
  type StockCategory,
  type StockCommand,
  type StockDraft
} from "./stock-draft";
import {
  linkFitsCategory,
  stockFieldErrors,
  stockUnits,
  suggestedStockUnit
} from "./stock-fields";
import { useFormGuard } from "@/hooks/use-form-guard";
import { StockCard, StockText } from "./stock-ui";
import { numberFormat } from "@/number-format";
import { BuilderAmountRow } from "@/recipes/builder-ui";
import { CatalogNameField } from "@/recipes/catalog-name-field";
import { UnitPicker } from "@/recipes/line-menu";

const saveLabels = {
  add: "inventory.save",
  receipt: "mobileInventory.save.receipt",
  manual_use: "mobileInventory.save.use",
  correction: "mobileInventory.save.correction",
  details: "mobileInventory.save.details",
  set_unit_cost: "mobileInventory.save.unitCost",
  reconcile: "inventory.reconcile.confirm"
} as const satisfies Record<StockAction, string>;
const categories = stockInputSchema.shape.category.options;

export function StockEditor({
  action,
  review,
  currency,
  stock,
  busy,
  retryOnly,
  error,
  onCancel,
  onSave
}: {
  action: StockAction;
  review?: InventoryStockHistoryResponse;
  currency: string | null;
  /** The brewer's other stock, for the unit they usually track. */
  stock: readonly InventoryStockItem[];
  busy: boolean;
  retryOnly: boolean;
  error: string | null;
  onCancel: () => void;
  onSave: (command: StockCommand | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const metric = Localization.getLocales()[0]?.measurementSystem === "metric";
  const { choices } = useStockChoices();
  // Keep the balance and linked uses the user actually opened the form with.
  const [snapshot] = useState(review);
  const item = snapshot?.stock;
  const [draft, setDraft] = useState<StockDraft>({
    name: item?.name ?? "",
    category: item?.category ?? "honey",
    unit: item?.quantity.unit ?? suggestedStockUnit("honey", "", stock, metric),
    amount:
      item && (action === "correction" || action === "reconcile")
        ? String(item.quantity.value)
        : "",
    notes: action === "details" ? (item?.notes ?? "") : "",
    catalogReference: item?.catalogReference ?? null
  });
  const valuation = action === "set_unit_cost";
  const pricing = action === "add" || action === "receipt" || valuation;
  const [priceDraft, setPriceDraft] = useState<PriceDraft>(() => ({
    amount: "",
    perAmount: valuation ? "1" : "",
    perUnit: draft.unit
  }));
  const [priceCurrency, setPriceCurrency] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<"price" | "stock" | "currency" | null>(
    null
  );
  // Problems show from the first save attempt, and clear as each one is fixed.
  const [attempt, setAttempt] = useState(0);
  const checked = attempt > 0;
  const cancel = useFormGuard({
    values: { draft, priceDraft },
    ownScreen: action === "add",
    busy,
    onClose: onCancel
  });
  // A unit the brewer picked stays when the category changes.
  const [unitChosen, setUnitChosen] = useState(false);
  const fields = stockFieldErrors(action, draft);
  const nameError =
    checked && fields.name ? t("mobileInventory.fieldErrors.name") : null;
  const quantityError =
    checked && fields.amount
      ? t(`mobileInventory.fieldErrors.${fields.amount}`)
      : null;
  const linked = draft.catalogReference
    ? choices.find(
        ({ reference }) =>
          reference.catalog === draft.catalogReference?.catalog &&
          reference.id === draft.catalogReference.id
      )
    : undefined;
  const disabled = busy || retryOnly;
  const count = action === "correction" || action === "reconcile";
  const amountLabel = t(
    count ? "inventory.actualQuantity" : "inventory.quantity"
  );
  const nameLabel = t("inventory.name");
  const notesLabel = t("inventory.notes");
  const format = (quantity: NonNullable<typeof item>["quantity"]) =>
    `${numberFormat(i18n.language, { maximumFractionDigits: 6 }).format(quantity.value)} ${t(`inventory.units.${quantity.unit}`)}`;

  function submit() {
    if (retryOnly) {
      onSave(null);
      return;
    }
    setAttempt((count) => count + 1);
    setInvalid(null);
    if (fields.name || fields.amount) return;
    if (pricing && priceDraft.amount.trim() && currency !== priceCurrency) {
      setInvalid("currency");
      return;
    }
    const value = parseDecimalInput(draft.amount);
    const price = pricing
      ? parseStockPrice(
          priceDraft,
          currency,
          draft.unit,
          valuation || value === null ? null : { value, unit: draft.unit }
        )
      : null;
    if (price === "invalid" || (valuation && price === null)) {
      setInvalid("price");
      return;
    }
    const command = buildStockCommand(
      action,
      draft,
      snapshot,
      randomUUID(),
      price
    );
    setInvalid(command ? null : "stock");
    if (command) onSave(command);
  }

  function resetIncompatiblePriceUnit(unit: StockDraft["unit"]) {
    const compatible: readonly StockDraft["unit"][] =
      compatibleQuantityUnits(unit);
    if (!compatible.includes(priceDraft.perUnit)) {
      setPriceDraft({ ...priceDraft, perUnit: unit, perAmount: "" });
    }
  }

  function changeCategory(
    category: StockCategory,
    patch: Partial<StockDraft> = {}
  ) {
    const unit =
      category === "packaging"
        ? "units"
        : unitChosen && draft.category !== "packaging"
          ? draft.unit
          : suggestedStockUnit(
              category,
              patch.name ?? draft.name,
              stock,
              metric
            );
    resetIncompatiblePriceUnit(unit);
    setDraft({
      ...draft,
      catalogReference: linkFitsCategory(draft.catalogReference, category)
        ? draft.catalogReference
        : null,
      ...patch,
      category,
      unit
    });
  }

  return (
    <Form attempt={attempt}>
      {action !== "add" && (
        <View>
          <StockText kind="heading">
            {action === "reconcile"
              ? t("inventory.reconcile.title")
              : t(`inventory.actions.${action}`)}
          </StockText>
          {item && action !== "details" ? (
            <StockText kind="muted">
              {t("inventory.actualQuantity")}: {format(item.quantity)}
            </StockText>
          ) : null}
        </View>
      )}
      {action === "add" ? (
        <>
          <CatalogNameField
            catalog={draft.category === "packaging" ? [] : choices}
            customHint={t("mobileInventory.customName")}
            editable={!disabled}
            hint={
              draft.category === "packaging" || draft.catalogReference
                ? undefined
                : t("mobileInventory.nameHint")
            }
            label={nameLabel}
            maxLength={200}
            name={draft.name}
            onChangeName={(name) => setDraft({ ...draft, name })}
            onSelect={(choice) =>
              changeCategory(choice.category, {
                name: choice.name,
                catalogReference: choice.reference
              })
            }
            placeholder={t("mobileInventory.nameSearch")}
            warning={nameError}
          />
          {draft.catalogReference ? (
            <CatalogLink
              name={linked?.name}
              disabled={disabled}
              onRemove={() => setDraft({ ...draft, catalogReference: null })}
            />
          ) : null}
          <CalculatorField label={t("inventory.category")}>
            <Chips
              compact
              label={t("inventory.category")}
              options={categories}
              optionLabel={(value) => t(`inventory.categories.${value}`)}
              onChange={(category) => {
                if (!disabled && category !== draft.category)
                  changeCategory(category);
              }}
              value={draft.category}
            />
          </CalculatorField>
        </>
      ) : null}
      {action === "details" ? (
        <>
          <CalculatorField label={nameLabel} warning={nameError}>
            <TextField
              accessibilityLabel={nameLabel}
              editable={!disabled}
              invalid={nameError !== null}
              maxLength={200}
              onChangeText={(name) => setDraft({ ...draft, name })}
              value={draft.name}
            />
          </CalculatorField>
          <StockCatalogField
            category={draft.category}
            value={draft.catalogReference}
            onChange={(catalogReference) =>
              setDraft({ ...draft, catalogReference })
            }
            disabled={disabled}
          />
        </>
      ) : null}
      {action !== "details" && !valuation && (
        <CalculatorField
          label={amountLabel}
          warning={quantityError}
          hint={
            action === "reconcile"
              ? t("inventory.reconcile.countHelp")
              : action === "correction"
                ? t("inventory.correctionHelp")
                : undefined
          }
        >
          <BuilderAmountRow
            field={
              <TextField
                accessibilityLabel={amountLabel}
                editable={!disabled}
                invalid={quantityError !== null}
                onChangeText={(amount) => setDraft({ ...draft, amount })}
                inputMode={
                  draft.category === "packaging" ? "numeric" : "decimal"
                }
                value={draft.amount}
              />
            }
            unit={
              action === "add" && draft.category !== "packaging" ? (
                <UnitPicker
                  label={t("inventory.unit")}
                  options={stockUnits(draft.category, metric)}
                  optionLabel={(value) => t(`inventory.units.${value}`)}
                  onChange={(unit) => {
                    if (disabled) return;
                    resetIncompatiblePriceUnit(unit);
                    setUnitChosen(true);
                    setDraft({ ...draft, unit });
                  }}
                  value={draft.unit}
                />
              ) : (
                <View style={editorStyles.unit}>
                  <StockText>{t(`inventory.units.${draft.unit}`)}</StockText>
                </View>
              )
            }
          />
        </CalculatorField>
      )}
      {action === "reconcile" && snapshot?.reconciliation ? (
        <StockCard>
          <StockText kind="heading">
            {t("inventory.reconcile.linksTitle")}
          </StockText>
          {snapshot.reconciliation.uses.length === 0 ? (
            <StockText>{t("inventory.reconcile.noLinks")}</StockText>
          ) : (
            snapshot.reconciliation.uses.map((use) => (
              <View key={use.id}>
                <StockText>
                  {use.name || t("inventory.reconcile.removedEntry")}
                </StockText>
                <StockText kind="muted">
                  {use.current
                    ? t("inventory.reconcile.baseline", {
                        previous: format(use.previous),
                        current: format(use.current)
                      })
                    : t("inventory.reconcile.unlink", {
                        previous: format(use.previous)
                      })}
                </StockText>
              </View>
            ))
          )}
        </StockCard>
      ) : null}
      {action === "manual_use" && item ? (
        <StorageSourceField
          stockId={item.id}
          value={draft.storageSource}
          disabled={disabled}
          onChange={(storageSource) => setDraft({ ...draft, storageSource })}
        />
      ) : null}
      {pricing ? (
        <StockPriceFields
          currency={currency}
          stockUnit={draft.unit}
          draft={priceDraft}
          required={valuation}
          disabled={disabled}
          warning={
            invalid === "currency"
              ? t("mobileInventory.currencyChanged")
              : invalid === "price"
                ? t("mobileInventory.invalidPrice")
                : null
          }
          onChange={(next) => {
            if (next.amount !== priceDraft.amount) setPriceCurrency(currency);
            setInvalid(null);
            setPriceDraft(next);
          }}
        />
      ) : null}
      {action === "receipt" &&
      item?.cost.unit_cost != null &&
      !priceDraft.amount.trim() ? (
        <StockText>{t("inventoryCosts.unpricedReceiptWarning")}</StockText>
      ) : null}
      <CalculatorField label={notesLabel}>
        <TextField
          accessibilityLabel={notesLabel}
          editable={!disabled}
          maxLength={5000}
          multiline
          onChangeText={(notes) => setDraft({ ...draft, notes })}
          value={draft.notes}
        />
      </CalculatorField>
      {/* A marked field explains itself; this is for anything else. */}
      {invalid === "stock" || error ? (
        <StockText kind="error">
          {invalid === "stock" ? t("inventory.invalid") : error}
        </StockText>
      ) : null}
      <FormActions
        label={
          busy
            ? t("equipment.saving")
            : retryOnly
              ? t("equipment.retry")
              : t(saveLabels[action])
        }
        onSave={submit}
        onCancel={cancel}
        busy={busy}
        disabled={valuation && !currency && !retryOnly}
      />
    </Form>
  );
}

const editorStyles = StyleSheet.create({
  unit: { justifyContent: "center", minWidth: 44 }
});
