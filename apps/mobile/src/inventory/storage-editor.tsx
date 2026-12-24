import { useQuery } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { useState } from "react";
import { ActivityIndicator } from "react-native";
import { useTranslation } from "react-i18next";

import type {
  InventoryLocation,
  InventoryOrganizedStock,
  UpdateInventoryStorageRequestBody
} from "@meadtools/api-contract";

import { Button } from "@/components/button";
import { Form } from "@/components/form";
import { TextField } from "@/components/text-field";
import { CalculatorField } from "@/components/calculator-ui";
import { useApiClient, useSession } from "@/providers/app-providers";

import { buildStorageChange, type AllocationDraft } from "./collection-draft";
import { CollectionSave } from "./collection-ui";
import { amountError } from "./stock-fields";
import { StockCard, StockHistoryRow, StockText } from "./stock-ui";
import { useFormGuard } from "@/hooks/use-form-guard";
import { numberFormat } from "@/number-format";
import { ChoiceMenu } from "@/recipes/line-menu";

export function StorageEditor({
  stock,
  locations,
  wholeUnits,
  busy,
  retryOnly,
  error,
  onSave,
  onCancel
}: {
  stock: InventoryOrganizedStock;
  locations: InventoryLocation[];
  wholeUnits: boolean;
  busy: boolean;
  retryOnly: boolean;
  error: string | null;
  onSave: (input: UpdateInventoryStorageRequestBody | null) => void;
  onCancel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [snapshot] = useState(stock);
  const [rows, setRows] = useState<AllocationDraft[]>(() =>
    snapshot.allocations.map((allocation) => ({
      key: randomUUID(),
      locationId: allocation.location_id,
      position: allocation.position,
      amount: String(allocation.quantity)
    }))
  );
  // Problems show from the first save attempt, and clear as each one is fixed.
  const [attempt, setAttempt] = useState(0);
  const cancel = useFormGuard({ values: rows, busy, onClose: onCancel });
  const disabled = busy || retryOnly;
  const [operationId] = useState(randomUUID);
  const valid = buildStorageChange(snapshot, rows, operationId, wholeUnits);
  const unit = t(`inventory.units.${snapshot.quantity.unit}`);
  const number = numberFormat(i18n.language, { maximumFractionDigits: 6 });

  function patch(key: string, change: Partial<AllocationDraft>) {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...change } : row))
    );
  }

  function submit() {
    if (retryOnly) {
      onSave(null);
      return;
    }
    setAttempt((count) => count + 1);
    if (valid) onSave(valid.input);
  }

  return (
    <Form attempt={attempt}>
      <StockText>
        {t("inventory.organization.onHand", {
          amount: number.format(snapshot.quantity.value),
          unit
        })}
      </StockText>
      {valid ? (
        <StockText kind="muted">
          {t("inventory.organization.unlocatedAmount", {
            amount: number.format(valid.unlocated),
            unit
          })}
        </StockText>
      ) : null}
      {!locations.length ? (
        <StockText kind="muted">
          {t("inventory.organization.createLocationHelp")}
        </StockText>
      ) : null}
      {rows.map((row, index) => {
        const issue = attempt
          ? amountError(row.amount, { whole: wholeUnits, allowZero: false })
          : null;
        return (
          <StockCard key={row.key}>
            <StockText kind="heading">
              {t("inventory.organization.positionNumber", { count: index + 1 })}
            </StockText>
            <CalculatorField label={t("inventory.organization.location")}>
              <ChoiceMenu
                disabled={disabled}
                label={t("inventory.organization.location")}
                options={locations.map(({ id }) => id)}
                value={row.locationId}
                onChange={(locationId) => patch(row.key, { locationId })}
                optionLabel={(id) =>
                  locations.find((item) => item.id === id)?.path ??
                  t("inventory.organization.unavailableLocation")
                }
              />
            </CalculatorField>
            <CalculatorField label={t("inventory.organization.position")}>
              <TextField
                accessibilityLabel={t("inventory.organization.position")}
                value={row.position}
                maxLength={200}
                onChangeText={(position) => patch(row.key, { position })}
                editable={!disabled}
              />
            </CalculatorField>
            <CalculatorField
              label={t("inventory.quantity")}
              hint={unit}
              warning={issue ? t(`mobileInventory.fieldErrors.${issue}`) : null}
            >
              <TextField
                invalid={issue !== null}
                accessibilityLabel={t("inventory.quantity")}
                value={row.amount}
                onChangeText={(amount) => patch(row.key, { amount })}
                inputMode={wholeUnits ? "numeric" : "decimal"}
                editable={!disabled}
              />
            </CalculatorField>
            <Button
              label={t("inventory.organization.removePosition")}
              onPress={() =>
                setRows((current) =>
                  current.filter(({ key }) => key !== row.key)
                )
              }
              disabled={disabled}
              destructive
            />
          </StockCard>
        );
      })}
      <Button
        label={t("inventory.organization.addPosition")}
        disabled={disabled || !locations.length || rows.length >= 100}
        onPress={() =>
          setRows((current) => [
            ...current,
            {
              key: randomUUID(),
              locationId: locations[0].id,
              position: "",
              amount: ""
            }
          ])
        }
      />
      <CollectionSave
        busy={busy}
        retryOnly={retryOnly}
        error={
          attempt &&
          !valid &&
          !rows.some((row) =>
            amountError(row.amount, { whole: wholeUnits, allowZero: false })
          )
            ? t("inventory.organization.invalidAllocations")
            : error
        }
        label="inventory.organization.saveStorage"
        onSave={submit}
        onCancel={cancel}
      />
    </Form>
  );
}

export function StorageHistory({ stockId }: { stockId: string }) {
  const { t, i18n } = useTranslation();
  const { session } = useSession();
  const api = useApiClient();
  const { isPending, isError, data, refetch } = useQuery({
    queryKey: ["inventory-storage", session?.id, stockId],
    queryFn: () => api.getInventoryStorageHistory(stockId)
  });
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short"
  });
  const number = numberFormat(i18n.language, { maximumFractionDigits: 6 });
  if (isPending)
    return <ActivityIndicator accessibilityLabel={t("inventory.loading")} />;
  if (isError || !data)
    return (
      <StockCard>
        <StockText kind="error">{t("inventory.loadError")}</StockText>
        <Button label={t("equipment.retry")} onPress={() => void refetch()} />
      </StockCard>
    );
  return (
    <>
      {!data.changes.length ? (
        <StockText kind="muted">
          {t("inventory.organization.noMovements")}
        </StockText>
      ) : null}
      {data.changes.length ? (
        <StockCard>
          {data.changes.map((change, index) => (
            <StockHistoryRow
              key={change.id}
              first={index === 0}
              title={`${change.location_path}${change.position ? ` · ${change.position}` : ""}`}
              value={`${number.format(change.delta)} ${t(`inventory.units.${change.unit}`)}`}
              details={[
                t(
                  change.reason === "move"
                    ? "inventory.organization.moved"
                    : "inventory.organization.balanceChange"
                ),
                t("mobileInventory.afterChange", {
                  value: number.format(change.balance_after),
                  unit: t(`inventory.units.${change.unit}`)
                }),
                date.format(new Date(change.created_at))
              ]}
            />
          ))}
        </StockCard>
      ) : null}
      {data.has_more ? (
        <StockText kind="muted">{t("inventory.recentHistory")}</StockText>
      ) : null}
    </>
  );
}
