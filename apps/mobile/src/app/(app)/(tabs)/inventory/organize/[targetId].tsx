import { randomUUID } from "expo-crypto";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Switch } from "react-native";
import { useTranslation } from "react-i18next";

import type {
  InventoryOrganizationResponse,
  UpdateInventoryStorageRequestBody
} from "@meadtools/api-contract";
import { validateAllocationTotal } from "@meadtools/inventory-domain";

import { Button } from "@/components/button";
import { Form } from "@/components/form";
import {
  CalculatorField,
  CalculatorScreen,
  Segmented
} from "@/components/calculator-ui";
import { Pressable } from "@/components/pressable";
import {
  CollectionGate,
  CollectionSave,
  StaleNotice,
  useBottleLabel
} from "@/inventory/collection-ui";
import { loadState } from "@/inventory/load-state";
import { StockCard, StockText, useStockStyles } from "@/inventory/stock-ui";
import { StorageEditor, StorageHistory } from "@/inventory/storage-editor";
import { useFormGuard } from "@/hooks/use-form-guard";
import { useInventoryOrganization } from "@/inventory/use-collections";
import { useInventoryChange } from "@/inventory/use-inventory-change";
import { useStockOverview } from "@/inventory/use-stock";
import { ChoiceMenu } from "@/recipes/line-menu";
import { useApiClient } from "@/providers/app-providers";
import { numberFormat } from "@/number-format";

const modes = ["categories", "storage", "storageHistory"] as const;

export default function OrganizeStockScreen() {
  const { t, i18n } = useTranslation();
  const { targetId, kind, name } = useLocalSearchParams<{
    targetId: string;
    kind?: "mead" | "stock";
    name?: string;
  }>();
  const router = useRouter();
  const api = useApiClient();
  const label = useBottleLabel();
  const overview = useInventoryOrganization();
  const stockOverview = useStockOverview();
  const { data } = overview;
  const allowed = data?.can_manage === true && loadState(overview) !== "failed";
  const targetKind = kind === "mead" ? "mead" : "stock";
  const [mode, setMode] = useState<(typeof modes)[number]>("categories");
  const [selection, setSelection] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const change = useInventoryChange("organization");
  const rows =
    data?.stock.filter((row) =>
      targetKind === "mead" ? row.mead_id === targetId : row.id === targetId
    ) ?? [];
  const row = rows.find(({ id }) => id === selection) ?? rows[0];
  const assigned =
    data?.assignments.find(
      (entry) => entry.kind === targetKind && entry.id === targetId
    )?.label_ids ?? [];
  const count = numberFormat(i18n.language, { maximumFractionDigits: 6 });
  const unit = row ? t(`inventory.units.${row.quantity.unit}`) : "";
  const unlocated = row
    ? validateAllocationTotal(
        row.quantity,
        row.allocations.map(({ quantity }) => quantity)
      )
    : null;
  const stockCategory = stockOverview.data?.stock.find(
    ({ id }) => id === targetId
  )?.category;

  function saveCategories(expected: string[] | null, next: string[]) {
    if (!allowed) return;
    const id = randomUUID();
    void change.save(
      expected
        ? () =>
            api.updateInventoryOrganization({
              action: "assign_labels",
              kind: targetKind,
              id: targetId,
              operation_id: id,
              label_ids: next,
              expected_label_ids: expected
            })
        : null,
      () => setEditing(false),
      () => setEditing(false)
    );
  }

  function saveStorage(input: UpdateInventoryStorageRequestBody | null) {
    if (!allowed || !row) return;
    void change.save(
      input ? () => api.updateInventoryStorage(row.id, input) : null,
      () => setEditing(false),
      () => setEditing(false)
    );
  }

  function stopEditing() {
    change.clear();
    setEditing(false);
  }

  function openEditor() {
    change.clear();
    setEditing(true);
  }

  return (
    <CalculatorScreen>
      <Stack.Screen options={{ title: t("inventory.organization.organize") }} />
      <CollectionGate
        error={loadState(overview) === "failed"}
        pending={overview.isPending}
        allowed={allowed}
        retry={() => void overview.refetch()}
      >
        {loadState(overview) === "stale" ? (
          <StaleNotice retry={() => void overview.refetch()} />
        ) : null}
        {name ? <StockText kind="heading">{name}</StockText> : null}
        {!editing ? (
          <Segmented
            label={t("inventory.organization.organize")}
            options={modes}
            value={mode}
            onChange={(next) => {
              setMode(next);
              change.clear();
            }}
            optionLabel={(option) =>
              option === "storageHistory"
                ? t("inventory.history")
                : t(`inventory.organization.${option}`)
            }
          />
        ) : null}
        {!editing && change.error ? (
          <StockText kind="error">{change.error}</StockText>
        ) : null}
        {mode !== "categories" && rows.length > 1 && !editing ? (
          <CalculatorField label={t("inventory.meads.bottleSize")}>
            <ChoiceMenu
              label={t("inventory.meads.bottleSize")}
              options={rows.map(({ id }) => id)}
              value={row?.id ?? null}
              onChange={setSelection}
              optionLabel={(id) => {
                const size = rows.find((stock) => stock.id === id)!;
                return label({
                  size_liters: size.bottle_size_liters ?? 0,
                  display_size: size.display_size
                });
              }}
            />
          </CalculatorField>
        ) : null}
        {mode === "categories" && data && editing ? (
          <CategoryAssignment
            expected={assigned}
            labels={data.labels}
            busy={change.busy}
            retryOnly={change.retryOnly}
            error={change.error}
            onSave={saveCategories}
            onCancel={stopEditing}
          />
        ) : null}
        {mode === "categories" && data && !editing ? (
          <StockCard>
            <StockText kind="heading">
              {t("inventory.organization.categories")}
            </StockText>
            {data.labels
              .filter(({ id }) => assigned.includes(id))
              .map(({ id, name: title }) => (
                <StockText key={id}>{title}</StockText>
              ))}
            {!assigned.length ? (
              <StockText kind="muted">
                {t("mobileInventory.noCategories")}
              </StockText>
            ) : null}
            {data.labels.length ? (
              <Button
                label={t("mobileInventory.editCategories")}
                onPress={openEditor}
                disabled={overview.isFetching}
              />
            ) : (
              <Button
                label={t("mobileInventory.createCategories")}
                onPress={() => router.push("/inventory/organization")}
              />
            )}
          </StockCard>
        ) : null}
        {mode !== "categories" && !row ? (
          <StockText kind="muted">
            {t("inventory.organization.noStock")}
          </StockText>
        ) : null}
        {mode === "storage" && row && !editing ? (
          <StockCard>
            <StockText>
              {t("inventory.organization.onHand", {
                amount: count.format(row.quantity.value),
                unit
              })}
            </StockText>
            {row.allocations.map((allocation) => (
              <StockText
                key={JSON.stringify([
                  allocation.location_id,
                  allocation.position
                ])}
              >
                {data?.locations.find(({ id }) => id === allocation.location_id)
                  ?.path ?? t("inventory.organization.unavailableLocation")}
                {allocation.position ? ` · ${allocation.position}` : ""} ·{" "}
                {count.format(allocation.quantity)} {unit}
              </StockText>
            ))}
            {unlocated !== null ? (
              <StockText kind="muted">
                {t("inventory.organization.unlocatedAmount", {
                  amount: count.format(unlocated),
                  unit
                })}
              </StockText>
            ) : null}
            {data?.locations.length || row.allocations.length ? (
              <Button
                label={t("mobileInventory.editStorage")}
                onPress={openEditor}
                disabled={
                  overview.isFetching ||
                  (targetKind === "stock" && stockOverview.isPending)
                }
              />
            ) : (
              <Button
                label={t("mobileInventory.createLocations")}
                onPress={() => router.push("/inventory/organization")}
              />
            )}
          </StockCard>
        ) : null}
        {mode === "storage" && row && data && editing ? (
          <StorageEditor
            key={row.id}
            stock={row}
            locations={data.locations}
            wholeUnits={targetKind === "mead" || stockCategory === "packaging"}
            busy={change.busy}
            retryOnly={change.retryOnly}
            error={change.error}
            onSave={saveStorage}
            onCancel={stopEditing}
          />
        ) : null}
        {mode === "storageHistory" && row ? (
          <StorageHistory stockId={row.id} />
        ) : null}
      </CollectionGate>
    </CalculatorScreen>
  );
}

function CategoryAssignment({
  labels,
  expected,
  busy,
  retryOnly,
  error,
  onSave,
  onCancel
}: {
  labels: InventoryOrganizationResponse["labels"];
  expected: string[];
  busy: boolean;
  retryOnly: boolean;
  error: string | null;
  onSave: (expected: string[] | null, selected: string[]) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const styles = useStockStyles();
  const [reviewed] = useState(expected);
  const [selected, setSelected] = useState(reviewed);
  const cancel = useFormGuard({
    values: [...selected].sort(),
    busy,
    onClose: onCancel
  });
  return (
    <Form>
      <StockText kind="muted">
        {t("inventory.organization.categoryHelp")}
      </StockText>
      {labels.map(({ id, name }) => {
        const checked = selected.includes(id);
        const disabled =
          busy || retryOnly || (!checked && selected.length >= 50);
        return (
          <Pressable
            key={id}
            accessibilityRole="switch"
            accessibilityLabel={name}
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            style={styles.row}
            onPress={() =>
              setSelected((current) =>
                current.includes(id)
                  ? current.filter((value) => value !== id)
                  : [...current, id]
              )
            }
          >
            <Switch
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              pointerEvents="none"
              style={{ alignSelf: "center" }}
              value={checked}
              disabled={disabled}
            />
            <StockText>{name}</StockText>
          </Pressable>
        );
      })}
      <CollectionSave
        busy={busy}
        retryOnly={retryOnly}
        error={error}
        label="inventory.organization.saveCategories"
        onSave={() => onSave(retryOnly ? null : reviewed, selected)}
        onCancel={cancel}
      />
    </Form>
  );
}
