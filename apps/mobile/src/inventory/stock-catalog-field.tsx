import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";

import {
  nutrientCatalog,
  stabilizerCatalog,
  type CatalogReference
} from "@meadtools/inventory-domain";

import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { useCatalog } from "@/catalogs/use-catalog";
import { CalculatorField } from "@/components/calculator-ui";
import { useApiClient } from "@/providers/app-providers";
import { catalogLabelKey } from "@/tools/calculator-input";

import type { StockCategory } from "./stock-draft";
import { ingredientStockCategory, type StockChoice } from "./stock-fields";
import { StockText, useStockStyles } from "./stock-ui";

type Choice = CatalogReference & { name: string };
type SelectionProps = {
  value: CatalogReference | null;
  onChange: (value: CatalogReference | null) => void;
  disabled: boolean;
};

export function StockCatalogField({
  category,
  ...selection
}: SelectionProps & { category: StockCategory }) {
  if (category === "packaging") return null;
  return category === "additive" ? (
    <AdditiveChoices {...selection} />
  ) : (
    <CatalogChoices
      {...selection}
      kind={category === "yeast" ? "yeasts" : "ingredients"}
    />
  );
}

function CatalogChoices({
  kind,
  ...selection
}: SelectionProps & { kind: "yeasts" | "ingredients" }) {
  const query = useCatalog(kind);
  const choices: Choice[] = (query.data?.data ?? []).map((item) => ({
    catalog: kind === "yeasts" ? "yeast" : "ingredient",
    id: String(item.id),
    name: "brand" in item ? `${item.brand} ${item.name}` : item.name
  }));
  return (
    <CatalogPicker {...selection} choices={choices} failed={query.isError} />
  );
}

function AdditiveChoices(selection: SelectionProps) {
  const api = useApiClient();
  const query = useQuery({
    queryKey: ["catalog", "additives"],
    queryFn: () => api.listAdditives()
  });
  const choices: Choice[] = [
    ...(query.data ?? []).map(({ id, name }) => ({
      id,
      name,
      catalog: "additive" as const
    })),
    ...nutrientCatalog.map((item) => ({
      ...item,
      catalog: "nutrient" as const
    })),
    ...stabilizerCatalog.map((item) => ({
      ...item,
      catalog: "additive" as const
    }))
  ];
  return (
    <CatalogPicker {...selection} choices={choices} failed={query.isError} />
  );
}

function CatalogPicker({
  value,
  onChange,
  disabled,
  choices,
  failed
}: SelectionProps & {
  choices: Choice[];
  failed: boolean;
}) {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState("");
  const query = search.trim().toLocaleLowerCase(i18n.language);
  const label = t("inventory.catalogLink");
  const current =
    value &&
    choices.find(
      (choice) => choice.catalog === value.catalog && choice.id === value.id
    );

  if (value) {
    return (
      <CalculatorField label={label}>
        <CatalogLink
          name={current?.name}
          disabled={disabled}
          onRemove={() => onChange(null)}
        />
      </CalculatorField>
    );
  }
  return (
    <CalculatorField
      label={label}
      hint={t(failed ? "inventory.catalogLoadError" : "inventory.catalogHelp")}
    >
      <TextField
        accessibilityLabel={label}
        autoCorrect={false}
        editable={!disabled}
        onChangeText={setSearch}
        placeholder={t("mobileInventory.catalogSearch")}
        value={search}
      />
      {query &&
        choices
          .filter(({ name }) =>
            name.toLocaleLowerCase(i18n.language).includes(query)
          )
          .slice(0, 6)
          .map(({ catalog, id, name }) => (
            <Button
              key={`${catalog}:${id}`}
              label={name}
              disabled={disabled}
              onPress={() => {
                onChange({ catalog, id });
                setSearch("");
              }}
            />
          ))}
    </CalculatorField>
  );
}

/** The catalog item stock is linked to, with a way to remove the link. */
export function CatalogLink({
  name,
  disabled,
  onRemove
}: {
  name: string | undefined;
  disabled: boolean;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const styles = useStockStyles();
  return (
    <View style={styles.row}>
      <View style={styles.rowName}>
        <StockText kind="muted">
          {name
            ? t("mobileInventory.linkedTo", { name })
            : t("mobileInventory.catalogLinked")}
        </StockText>
      </View>
      <Button
        label={t("mobileInventory.removeLink")}
        disabled={disabled}
        onPress={onRemove}
      />
    </View>
  );
}

/** Every catalog item a new stock item can be named after. */
export function useStockChoices(): { choices: StockChoice[]; failed: boolean } {
  const { t } = useTranslation();
  const ingredients = useCatalog("ingredients");
  const yeasts = useCatalog("yeasts");
  const additives = useCatalog("additives");
  const choices = useMemo<StockChoice[]>(() => {
    const choice = (
      catalog: CatalogReference["catalog"],
      id: string,
      name: string,
      category: StockChoice["category"]
    ) => ({
      id: `${catalog}:${id}`,
      name,
      category,
      reference: { catalog, id }
    });
    return [
      ...(ingredients.data?.data ?? []).map((item) =>
        choice(
          "ingredient",
          String(item.id),
          t(catalogLabelKey(item.name), { defaultValue: item.name }),
          ingredientStockCategory(item.name, item.category)
        )
      ),
      ...(yeasts.data?.data ?? []).map((item) =>
        choice("yeast", String(item.id), `${item.brand} ${item.name}`, "yeast")
      ),
      ...(additives.data?.data ?? []).map((item) =>
        choice("additive", String(item.id), item.name, "additive")
      ),
      ...nutrientCatalog.map((item) =>
        choice("nutrient", item.id, item.name, "additive")
      ),
      ...stabilizerCatalog.map((item) =>
        choice("additive", item.id, item.name, "additive")
      )
    ];
  }, [additives.data, ingredients.data, yeasts.data, t]);
  return {
    choices,
    failed: ingredients.isError && yeasts.isError && additives.isError
  };
}
