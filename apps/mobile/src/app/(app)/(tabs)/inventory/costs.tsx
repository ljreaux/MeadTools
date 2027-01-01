import { useQuery } from "@tanstack/react-query";
import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useTranslation } from "react-i18next";

import type { UpdateInventoryCostExclusionsRequestBody } from "@meadtools/api-contract";

import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { CalculatorField, CalculatorScreen } from "@/components/calculator-ui";
import { DisclosureIcon } from "@/components/disclosure-icon";
import { Pressable } from "@/components/pressable";
import {
  CollectionGate,
  CollectionSave,
  StaleNotice
} from "@/inventory/collection-ui";
import { loadState } from "@/inventory/load-state";
import { CurrencyPicker } from "@/inventory/price-fields";
import {
  StockCard,
  StockLinkRow,
  StockText,
  useStockStyles
} from "@/inventory/stock-ui";
import { useCostExclusions } from "@/inventory/use-cost-exclusions";
import { useInventoryChange } from "@/inventory/use-inventory-change";
import { useStockOverview } from "@/inventory/use-stock";
import { useApiClient, useSession } from "@/providers/app-providers";

/** The picker renders inside a scroll view, so it shows the first matches and asks for a search to narrow the rest. */
const RECIPE_LIMIT = 25;

export default function InventoryCostsScreen() {
  const { t, i18n } = useTranslation();
  const api = useApiClient();
  const { session } = useSession();
  const router = useRouter();
  const styles = useStockStyles();
  const overview = useStockOverview();
  const allowed =
    overview.data?.can_manage === true && loadState(overview) !== "failed";
  const exclusions = useCostExclusions(allowed);
  const change = useInventoryChange("costs");
  const [editingCurrency, setEditingCurrency] = useState(false);
  const [currency, setCurrency] = useState<string | null>(null);
  const [exclusionName, setExclusionName] = useState("");
  const [showRecipes, setShowRecipes] = useState(false);
  const [search, setSearch] = useState("");
  const current = overview.data?.currency ?? null;
  const recipes = useQuery({
    queryKey: ["recipes", session?.id],
    queryFn: () => api.listRecipes(),
    enabled: allowed && showRecipes && Boolean(session)
  });
  const needle = search.trim().toLocaleLowerCase(i18n.language);
  const matches = recipes.data?.filter((recipe) =>
    (recipe.name || t("untitledRecipe"))
      .toLocaleLowerCase(i18n.language)
      .includes(needle)
  );
  const disabled = change.busy || change.retryOnly;

  function save(request: (() => Promise<unknown>) | null, done: () => void) {
    if (allowed)
      void change.save(request, done, () => setEditingCurrency(false));
  }

  function changeExclusion(
    input: UpdateInventoryCostExclusionsRequestBody | null
  ) {
    save(input ? () => api.updateInventoryCostExclusions(input) : null, () =>
      setExclusionName("")
    );
  }

  return (
    <CalculatorScreen>
      <Stack.Screen options={{ title: t("mobileInventory.costs") }} />
      <CollectionGate
        error={loadState(overview) === "failed"}
        pending={overview.isPending}
        allowed={allowed}
        retry={() => void overview.refetch()}
      >
        {loadState(overview) === "stale" ? (
          <StaleNotice retry={() => void overview.refetch()} />
        ) : null}
        <StockCard>
          <StockText kind="heading">{t("inventoryCosts.currency")}</StockText>
          <StockText>
            {current
              ? t("inventoryCosts.currencyCurrent", { currency: current })
              : t("inventoryCosts.currencyUnset")}
          </StockText>
          <StockText kind="muted">{t("inventoryCosts.currencyHelp")}</StockText>
          {editingCurrency ? (
            <>
              <CurrencyPicker
                value={currency}
                onChange={setCurrency}
                disabled={disabled}
              />
              <CollectionSave
                busy={change.busy}
                saveDisabled={
                  !change.retryOnly && (!currency || currency === current)
                }
                retryOnly={change.retryOnly}
                error={change.error}
                label="save"
                onSave={() =>
                  save(
                    change.retryOnly || !currency
                      ? null
                      : () => api.updateInventoryCurrency({ currency }),
                    () => setEditingCurrency(false)
                  )
                }
                onCancel={() => {
                  change.clear();
                  setEditingCurrency(false);
                }}
              />
            </>
          ) : (
            <Button
              label={t(
                current
                  ? "inventoryCosts.currencyChange"
                  : "inventoryCosts.currencyChoose"
              )}
              disabled={disabled}
              onPress={() => {
                change.clear();
                setCurrency(current);
                setEditingCurrency(true);
              }}
            />
          )}
        </StockCard>
        <StockCard>
          <StockText kind="heading">
            {t("inventoryCosts.excludedListLabel")}
          </StockText>
          <StockText kind="muted">
            {t("inventoryCosts.excludedListHelp")}
          </StockText>
          {exclusions.isPending ? (
            <ActivityIndicator />
          ) : exclusions.isError ? (
            <Button
              label={t("equipment.retry")}
              onPress={() => void exclusions.refetch()}
            />
          ) : (
            exclusions.data?.exclusions.map(({ id, name }) => (
              <View style={styles.row} key={id}>
                <View style={styles.rowName}>
                  <StockText>{name}</StockText>
                </View>
                <Button
                  label={t("inventoryCosts.include")}
                  accessibilityLabel={t("inventoryCosts.includeNamed", {
                    name
                  })}
                  disabled={disabled || editingCurrency}
                  onPress={() => changeExclusion({ action: "include", id })}
                />
              </View>
            ))
          )}
          <CalculatorField label={t("mobileInventory.exclusionName")}>
            <TextField
              accessibilityLabel={t("mobileInventory.exclusionName")}
              value={exclusionName}
              onChangeText={setExclusionName}
              maxLength={200}
              editable={!disabled && !editingCurrency}
            />
          </CalculatorField>
          {change.retryOnly && !editingCurrency ? (
            <CollectionSave
              {...change}
              label="inventoryCosts.exclude"
              onSave={() => changeExclusion(null)}
            />
          ) : (
            <Button
              label={t("inventoryCosts.exclude")}
              disabled={disabled || editingCurrency || !exclusionName.trim()}
              onPress={() =>
                changeExclusion({
                  action: "exclude",
                  name: exclusionName.trim(),
                  catalog_reference: null
                })
              }
            />
          )}
          {!editingCurrency && !change.retryOnly && change.error ? (
            <StockText kind="error">{change.error}</StockText>
          ) : null}
        </StockCard>
        <StockCard>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showRecipes }}
            onPress={() => setShowRecipes(!showRecipes)}
            style={({ pressed }) => [styles.listTop, pressed && styles.dim]}
          >
            <View style={styles.rowName}>
              <StockText kind="heading">
                {t("mobileInventory.recipeEstimates")}
              </StockText>
            </View>
            <DisclosureIcon open={showRecipes} />
          </Pressable>
          {showRecipes ? (
            <>
              {recipes.isPending ? (
                <ActivityIndicator />
              ) : recipes.isError ? (
                <Button
                  label={t("equipment.retry")}
                  onPress={() => void recipes.refetch()}
                />
              ) : (
                <>
                  <TextField
                    accessibilityLabel={t("mobileInventory.findRecipe")}
                    placeholder={t("mobileInventory.findRecipe")}
                    value={search}
                    onChangeText={setSearch}
                    autoCorrect={false}
                  />
                  {matches?.length ? (
                    <View>
                      {matches.slice(0, RECIPE_LIMIT).map((recipe, index) => (
                        <StockLinkRow
                          key={recipe.id}
                          first={index === 0}
                          label={recipe.name || t("untitledRecipe")}
                          onPress={() =>
                            router.push({
                              pathname: "/cost-summary",
                              params: {
                                recipeId: String(recipe.id),
                                name: recipe.name
                              }
                            })
                          }
                        />
                      ))}
                    </View>
                  ) : (
                    <StockText kind="muted">
                      {t("mobileInventory.noRecipeEstimates")}
                    </StockText>
                  )}
                  {matches && matches.length > RECIPE_LIMIT ? (
                    <StockText kind="muted">
                      {t("mobileInventory.recipeLimit", {
                        shown: RECIPE_LIMIT,
                        total: matches.length
                      })}
                    </StockText>
                  ) : null}
                </>
              )}
            </>
          ) : null}
        </StockCard>
      </CollectionGate>
    </CalculatorScreen>
  );
}
