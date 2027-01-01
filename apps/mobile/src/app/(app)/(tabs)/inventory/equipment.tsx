import { Stack, useFocusEffect } from "expo-router";
import { memo, useCallback, useMemo, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import type { EquipmentItem } from "@meadtools/api-contract";
import { spacing, typography } from "@meadtools/design-tokens";
import { groupEquipment } from "@meadtools/inventory-domain";

import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { CalculatorScreen, Segmented } from "@/components/calculator-ui";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import { CollectionGate, StaleNotice } from "@/inventory/collection-ui";
import { loadState } from "@/inventory/load-state";
import { brewLabel } from "@/inventory/equipment-assignment";
import { StockCard, StockText, useStockStyles } from "@/inventory/stock-ui";
import { useEquipment } from "@/inventory/use-equipment";
import { SplitPlaceholder, useSplitLayout } from "@/layout/split-layout";
import { useScrollContentWidth } from "@/layout/use-content-width";
import { numberFormat } from "@/number-format";

const equipmentFilters = ["all", "vessel", "other"] as const;
type EquipmentGroup = ReturnType<typeof groupEquipment<EquipmentItem>>[number];

export default function EquipmentScreen() {
  const { mode } = useSplitLayout();
  const { t } = useTranslation();
  const { data } = useEquipment();
  // Beside the list, this screen is the empty detail pane, its title left to
  // the list's heading.
  return (
    <>
      <Stack.Screen
        options={{ title: mode === "split" ? "" : t("equipment.title") }}
      />
      {mode === "split" ? (
        <SplitPlaceholder
          message={
            data?.can_manage
              ? t("mobileInventory.equipmentSplitPlaceholder")
              : ""
          }
        />
      ) : (
        <EquipmentList />
      )}
    </>
  );
}

/** Equipment, as its own screen or in the list pane beside an item. */
export function EquipmentList() {
  const contentWidth = useScrollContentWidth("wide", spacing.lg);
  const { t, i18n } = useTranslation();
  const { open: openItem } = useSplitLayout();
  const { colors } = useThemeColors();
  const { data, refetch, error, isPending } = useEquipment();
  // Only a pull shows the spinner; the refetch on focus stays in the background.
  const [pulling, setPulling] = useState(false);
  const pullToRefresh = () => {
    setPulling(true);
    void refetch().finally(() => setPulling(false));
  };
  const [search, setSearch] = useState("");
  const [filter, setFilter] =
    useState<(typeof equipmentFilters)[number]>("all");
  useFocusEffect(
    useCallback(() => {
      void refetch({ cancelRefetch: false });
    }, [refetch])
  );
  const needle = search.trim().toLocaleLowerCase(i18n.language);
  const equipment = data?.equipment;
  const groups = useMemo(
    () =>
      groupEquipment(equipment ?? []).filter(
        ({ item, units }) =>
          (filter === "all" || item.type === filter) &&
          units.some((unit) =>
            [
              unit.name,
              unit.label,
              unit.notes,
              unit.brew?.name,
              unit.brew?.recipe_name
            ].some((text) =>
              text?.toLocaleLowerCase(i18n.language).includes(needle)
            )
          )
      ),
    [equipment, filter, needle, i18n.language]
  );
  const open = useCallback(
    (groupId: string) =>
      openItem({
        pathname: "/inventory/equipment/[groupId]",
        params: { groupId }
      }),
    [openItem]
  );
  const renderItem = useCallback(
    ({ item }: { item: EquipmentGroup }) => (
      <EquipmentRow group={item} onPress={open} />
    ),
    [open]
  );

  const loaded = loadState({ data, error });
  if (loaded === "failed" || isPending || data?.can_manage !== true) {
    return (
      <CalculatorScreen>
        <CollectionGate
          error={loaded === "failed"}
          pending={isPending}
          allowed={data?.can_manage === true}
          retry={() => void refetch()}
        >
          {null}
        </CollectionGate>
      </CalculatorScreen>
    );
  }

  return (
    <FlatList
      data={groups}
      keyExtractor={(group) => group.id}
      renderItem={renderItem}
      onLayout={contentWidth.onLayout}
      contentContainerStyle={[listStyles.content, contentWidth.style]}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      refreshing={pulling}
      onRefresh={pullToRefresh}
      ListHeaderComponent={
        <View style={listStyles.header}>
          {loaded === "stale" ? (
            <StaleNotice retry={() => void refetch()} />
          ) : null}
          <Button
            label={t("equipment.add")}
            onPress={() => open("new")}
            primary
          />
          {data.equipment.length ? (
            <>
              <TextField
                accessibilityLabel={t("equipment.search")}
                placeholder={t("equipment.search")}
                value={search}
                onChangeText={setSearch}
                autoCorrect={false}
                clearButtonMode="while-editing"
              />
              <Segmented
                label={t("equipment.filter")}
                options={equipmentFilters}
                value={filter}
                onChange={setFilter}
                optionLabel={(value) => t(`equipment.filters.${value}`)}
              />
            </>
          ) : (
            <StockCard>
              <StockText kind="heading">{t("equipment.emptyTitle")}</StockText>
              <StockText>{t("equipment.emptyDescription")}</StockText>
            </StockCard>
          )}
        </View>
      }
      ListEmptyComponent={
        data.equipment.length ? (
          <StockText kind="muted">{t("equipment.noMatches")}</StockText>
        ) : null
      }
    />
  );
}

/** A piece of equipment as a compact row: name and how many, then its size and the brews using it. */
const EquipmentRow = memo(function EquipmentRow({
  group,
  onPress
}: {
  group: EquipmentGroup;
  onPress: (groupId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const { colors } = useThemeColors();
  const styles = useStockStyles();
  const { selectedId } = useSplitLayout();
  const { id, item, units, total, available } = group;
  const selected = id === selectedId;
  const number = numberFormat(i18n.language, { maximumFractionDigits: 6 });
  const count =
    item.type === "vessel"
      ? t("mobileInventory.availableOf", { available, total })
      : total > 1
        ? t("mobileInventory.equipmentCount", { count: total })
        : null;
  const detail = [
    t(item.type === "vessel" ? "equipment.vessel" : "equipment.tool"),
    item.capacity
      ? `${number.format(item.capacity.value)} ${t(`equipment.units.${item.capacity.unit}`)}`
      : null
  ]
    .filter(Boolean)
    .join(" · ");
  const brews = units.flatMap(({ brew }) =>
    brew ? [brewLabel(brew, t("equipment.untitledBrew"))] : []
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => onPress(id)}
      style={({ pressed }) => [
        styles.card,
        listStyles.row,
        selected && [listStyles.selected, { borderColor: colors.accent }],
        pressed && styles.dim
      ]}
    >
      <View style={listStyles.top}>
        <Text
          numberOfLines={2}
          style={[styles.body, styles.heading, listStyles.name]}
        >
          {item.name}
        </Text>
        {count ? (
          <Text style={[styles.body, listStyles.count]}>{count}</Text>
        ) : null}
      </View>
      <Text style={[styles.body, styles.muted, listStyles.detail]}>
        {detail}
      </Text>
      {brews.length ? (
        <Text numberOfLines={2} style={[styles.body, listStyles.detail]}>
          {t("mobileInventory.inBrew", { name: brews.join(", ") })}
        </Text>
      ) : null}
    </Pressable>
  );
});

const listStyles = StyleSheet.create({
  content: { gap: spacing.sm, padding: spacing.lg },
  header: { gap: spacing.md, marginBottom: spacing.xs },
  row: { gap: spacing.xs, paddingVertical: spacing.md },
  // A thicker border, with the padding taking up the difference.
  selected: {
    borderWidth: 2,
    paddingHorizontal: spacing.lg - 1,
    paddingVertical: spacing.md - 1
  },
  top: { alignItems: "center", flexDirection: "row", gap: spacing.md },
  name: { flex: 1 },
  count: {
    flexShrink: 0,
    fontVariant: ["tabular-nums"],
    fontWeight: typography.weight.bold,
    maxWidth: "50%"
  },
  detail: { fontSize: typography.size.caption }
});
