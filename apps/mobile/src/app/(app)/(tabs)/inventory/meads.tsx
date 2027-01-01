import { Stack, useFocusEffect } from "expo-router";
import { memo, useCallback, useMemo, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import type { FinishedMeadOverviewResponse } from "@meadtools/api-contract";
import { spacing, typography } from "@meadtools/design-tokens";
import { finishedMeadTotals } from "@meadtools/inventory-domain";

import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { CalculatorScreen } from "@/components/calculator-ui";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import {
  CollectionGate,
  StaleNotice,
  useBottleLabel
} from "@/inventory/collection-ui";
import { loadState } from "@/inventory/load-state";
import { StockCard, StockText, useStockStyles } from "@/inventory/stock-ui";
import { useFinishedMeads } from "@/inventory/use-collections";
import { SplitPlaceholder, useSplitLayout } from "@/layout/split-layout";
import { useScrollContentWidth } from "@/layout/use-content-width";
import { numberFormat } from "@/number-format";

type Mead = FinishedMeadOverviewResponse["meads"][number];

export default function FinishedMeadsScreen() {
  const { mode } = useSplitLayout();
  const { t } = useTranslation();
  const { data } = useFinishedMeads();
  // Beside the list, this screen is the empty detail pane, its title left to
  // the list's heading.
  const title = (
    <Stack.Screen
      options={{ title: mode === "split" ? "" : t("inventory.meads.title") }}
    />
  );
  if (mode === "split") {
    return (
      <>
        {title}
        <SplitPlaceholder
          message={
            data?.can_manage ? t("mobileInventory.meadsSplitPlaceholder") : ""
          }
        />
      </>
    );
  }
  return (
    <>
      {title}
      <MeadList />
    </>
  );
}

/** Finished meads, as their own screen or in the list pane beside a mead. */
export function MeadList() {
  const contentWidth = useScrollContentWidth("wide", spacing.lg);
  const { t, i18n } = useTranslation();
  const { open: openItem } = useSplitLayout();
  const { colors } = useThemeColors();
  const { data, error, isPending, refetch } = useFinishedMeads();
  // Only a pull shows the spinner; the refetch on focus stays in the background.
  const [pulling, setPulling] = useState(false);
  const pullToRefresh = () => {
    setPulling(true);
    void refetch().finally(() => setPulling(false));
  };
  const [search, setSearch] = useState("");
  useFocusEffect(
    useCallback(() => {
      void refetch({ cancelRefetch: false });
    }, [refetch])
  );
  const filter = search.trim().toLocaleLowerCase(i18n.language);
  const meads = data?.meads;
  const matches = useMemo(
    () =>
      meads?.filter(({ name }) =>
        name.toLocaleLowerCase(i18n.language).includes(filter)
      ) ?? [],
    [meads, filter, i18n.language]
  );
  const open = useCallback(
    (meadId: string) =>
      openItem({ pathname: "/inventory/mead/[meadId]", params: { meadId } }),
    [openItem]
  );
  const renderItem = useCallback(
    ({ item }: { item: Mead }) => <MeadRow mead={item} onPress={open} />,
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
    <>
      <FlatList
        data={matches}
        keyExtractor={(mead) => mead.id}
        renderItem={renderItem}
        onLayout={contentWidth.onLayout}
        contentContainerStyle={[listStyles.content, contentWidth.style]}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.background }}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        refreshing={pulling}
        onRefresh={pullToRefresh}
        initialNumToRender={14}
        windowSize={9}
        ListHeaderComponent={
          <View style={listStyles.header}>
            {loaded === "stale" ? (
              <StaleNotice retry={() => void refetch()} />
            ) : null}
            <Button
              label={t("inventory.meads.add")}
              onPress={() => open("new")}
              primary
            />
            {meads?.length ? (
              <TextField
                accessibilityLabel={t("inventory.meads.search")}
                placeholder={t("inventory.meads.search")}
                value={search}
                onChangeText={setSearch}
                autoCorrect={false}
                clearButtonMode="while-editing"
              />
            ) : (
              <StockCard>
                <StockText kind="heading">
                  {t("inventory.meads.emptyTitle")}
                </StockText>
                <StockText>{t("inventory.meads.emptyDescription")}</StockText>
              </StockCard>
            )}
          </View>
        }
        ListEmptyComponent={
          filter && meads?.length ? (
            <StockText kind="muted">{t("inventory.noMatches")}</StockText>
          ) : null
        }
      />
    </>
  );
}

/** A finished mead as a compact row: name and bottle count, then volume and sizes. */
const MeadRow = memo(function MeadRow({
  mead,
  onPress
}: {
  mead: Mead;
  onPress: (meadId: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const { colors } = useThemeColors();
  const styles = useStockStyles();
  const { selectedId } = useSplitLayout();
  const selected = mead.id === selectedId;
  const label = useBottleLabel();
  const total = finishedMeadTotals(mead.bottles);
  const number = numberFormat(i18n.language, { maximumFractionDigits: 3 });
  const detail = [
    t("inventory.meads.totalVolume", { volume: number.format(total.liters) }),
    ...mead.bottles.map(
      (bottle) => `${label(bottle)} × ${number.format(bottle.quantity)}`
    )
  ].join(" · ");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => onPress(mead.id)}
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
          {mead.name}
        </Text>
        <Text style={[styles.body, listStyles.count]}>
          {t("inventory.meads.bottleCount", { count: total.bottles })}
        </Text>
      </View>
      <Text
        numberOfLines={2}
        style={[styles.body, styles.muted, listStyles.detail]}
      >
        {detail}
      </Text>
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
  count: { fontVariant: ["tabular-nums"], fontWeight: typography.weight.bold },
  detail: { fontSize: typography.size.caption }
});
