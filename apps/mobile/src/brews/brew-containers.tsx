import { useQuery, useQueryClient } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import type { MeadToolsApiClient } from "@meadtools/api-client";
import type {
  BrewContainerChange,
  EquipmentItem
} from "@meadtools/api-contract";
import type { BrewStage } from "@meadtools/brew-domain";
import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";
import {
  activeContainerGroups,
  addContainerGroup,
  addableContainerGroups,
  brewContainerIds,
  buildContainerChange,
  containerSummary,
  containersChanged,
  eligibleUnits,
  removeContainerGroup,
  setUnlabeledCount,
  toggleContainerUnit,
  unlabeledCount,
  vesselGroups
} from "@meadtools/inventory-domain";

import { Button } from "@/components/button";
import { DisclosureIcon } from "@/components/disclosure-icon";
import { Pressable } from "@/components/pressable";
import { useIsOnline } from "@/hooks/useIsOnline";
import { useThemeColors } from "@/hooks/useThemeColors";
import { useApiClient, useSession } from "@/providers/app-providers";

import { containerErrorKey } from "./brew-containers-logic";
import { numberFormat } from "@/number-format";

const keys = {
  inventory: (userId: unknown, brewId: string) =>
    ["brew-inventory", userId, brewId] as const,
  // Shared with the Inventory equipment screen.
  equipment: (userId: unknown) => ["equipment", userId] as const
};

/** The brew's container access, history and the account's equipment. Online only. */
export function useBrewContainerData(brewId: string) {
  const api = useApiClient();
  const { session } = useSession();
  const online = useIsOnline();
  const inventory = useQuery({
    queryKey: keys.inventory(session?.id, brewId),
    queryFn: () => api.getBrewInventory(brewId),
    enabled: Boolean(session && brewId && online),
    retry: 1
  });
  const canManage = inventory.data?.can_manage === true;
  const equipment = useQuery({
    queryKey: keys.equipment(session?.id),
    queryFn: () => api.getEquipment(),
    enabled: Boolean(session && online && canManage),
    retry: 1
  });
  return {
    online,
    pending: online && inventory.isPending,
    inventoryError: inventory.isError,
    canManage,
    events: inventory.data?.vessel_events ?? [],
    equipment: equipment.data?.equipment ?? [],
    equipmentLoading: canManage && equipment.isPending,
    equipmentError: equipment.isError,
    retry: () =>
      void (inventory.isError ? inventory.refetch() : equipment.refetch())
  };
}

export type BrewContainerData = ReturnType<typeof useBrewContainerData>;

/** Reloads a brew's container access, history and equipment, so pulling to refresh picks up Premium changes. */
export function useRefreshBrewContainers(brewId: string | undefined) {
  const { session } = useSession();
  const queryClient = useQueryClient();
  return () => {
    if (!brewId) return Promise.resolve();
    return Promise.all([
      queryClient.invalidateQueries({
        queryKey: keys.inventory(session?.id, brewId)
      }),
      queryClient.invalidateQueries({ queryKey: keys.equipment(session?.id) })
    ]);
  };
}

/**
 * A container draft, like the web's useBrewContainerChoice: nothing changes
 * until the draft is sent with a stage (the current one, or the next).
 */
export function useContainerDraft(brewId: string, data: BrewContainerData) {
  const [draft, setDraftState] = useState<{
    ids: string[];
    expected: string[];
  } | null>(null);
  const [includedGroups, setIncludedGroups] = useState<string[]>([]);
  const operation = useRef<{ signature: string; id: string } | null>(null);
  const current = brewContainerIds(data.equipment, brewId);
  const selected = draft?.ids ?? current;
  const changePending = draft !== null && containersChanged(current, selected);

  function setDraft(ids: string[]) {
    setDraftState((previous) => ({
      ids,
      expected: previous?.expected ?? current
    }));
  }

  function include(groupId: string) {
    setIncludedGroups((previous) =>
      previous.includes(groupId) ? previous : [...previous, groupId]
    );
  }

  function reset() {
    setDraftState(null);
    setIncludedGroups([]);
    operation.current = null;
  }

  /** The `containers` change to send, with a stable operation ID so a retry is never applied twice. */
  function change(): BrewContainerChange | undefined {
    if (!changePending || draft === null) return undefined;
    const signature = JSON.stringify([draft.expected, selected]);
    if (operation.current?.signature !== signature)
      operation.current = { signature, id: randomUUID() };
    return buildContainerChange({
      canManage: data.canManage,
      current,
      draft: { expected: draft.expected, ids: selected },
      operationId: operation.current.id
    });
  }

  return {
    selected,
    includedGroups,
    setDraft,
    include,
    setIncludedGroups,
    reset,
    change,
    changePending
  };
}

export type ContainerDraft = ReturnType<typeof useContainerDraft>;

/** Saves a container change with a stage, refreshing the brew, its history and equipment availability. */
export async function saveBrewContainers(
  api: MeadToolsApiClient,
  queryClient: ReturnType<typeof useQueryClient>,
  userId: unknown,
  brewId: string,
  input: {
    stage: BrewStage;
    containers: BrewContainerChange;
    stage_change_datetime?: string;
  }
) {
  await api.updateBrew(brewId, input);
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["brew", userId, brewId] }),
    queryClient.invalidateQueries({ queryKey: ["brews", userId] }),
    queryClient.invalidateQueries({ queryKey: keys.inventory(userId, brewId) }),
    queryClient.invalidateQueries({ queryKey: keys.equipment(userId) })
  ]);
}

export { containerErrorKey };

/**
 * The container field (web BrewContainerFields): a summary, and when
 * editing, each container type with a count for unlabeled units, labeled
 * units to tick, and types to add.
 */
export function ContainerEditor({
  brewId,
  data,
  draft,
  disabled,
  stageHint
}: {
  brewId: string;
  data: BrewContainerData;
  draft: ContainerDraft;
  disabled?: boolean;
  /** Shown when the containers go with a stage change. */
  stageHint?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const [editing, setEditing] = useState(false);
  const number = numberFormat(i18n.language, { maximumFractionDigits: 6 });
  const groups = vesselGroups(data.equipment);
  const { selected } = draft;
  const active = activeContainerGroups(groups, selected, draft.includedGroups);
  const addable = addableContainerGroups(groups, active, brewId);
  const summary = containerSummary(groups, selected)
    .map(({ name, count }) => `${name} × ${count}`)
    .join(", ");

  function details(item: EquipmentItem, available: number, total: number) {
    const capacity = item.capacity
      ? `${number.format(item.capacity.value)} ${t(`equipment.units.${item.capacity.unit}`)} · `
      : "";
    return `${capacity}${t("equipment.groupAvailability", { available, total })}`;
  }

  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <Text style={[styles.label, styles.grow]}>
          {t("brewInventory.containersForStage")}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{
            disabled: disabled || data.equipmentLoading || data.equipmentError,
            expanded: editing
          }}
          disabled={disabled || data.equipmentLoading || data.equipmentError}
          onPress={() => setEditing(!editing)}
          style={({ pressed }) => [styles.link, pressed && styles.dim]}
        >
          <Text style={styles.linkText}>
            {t(
              editing
                ? "brewInventory.doneContainers"
                : "brewInventory.changeContainers"
            )}
          </Text>
        </Pressable>
      </View>
      {data.equipmentLoading ? (
        <View accessibilityLiveRegion="polite" style={styles.row}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.muted}>{t("equipment.loading")}</Text>
        </View>
      ) : data.equipmentError ? (
        <View style={styles.gap}>
          <Text accessibilityRole="alert" style={styles.body}>
            {t("equipment.loadError")}
          </Text>
          <Button label={t("mobileBrews.retry")} onPress={data.retry} />
        </View>
      ) : !editing ? (
        <Text style={styles.muted}>
          {summary || t("brewInventory.noContainers")}
        </Text>
      ) : (
        <>
          {active.map((group) => {
            const eligible = eligibleUnits(group, brewId);
            const labeled = eligible.filter((unit) => unit.label);
            const { max, count } = unlabeledCount(selected, group, brewId);
            const name = group.item.name;
            function setCount(next: number) {
              draft.include(group.id);
              const ids = setUnlabeledCount(selected, group, brewId, next);
              if (ids) draft.setDraft(ids);
            }
            return (
              <View key={group.id} style={styles.group}>
                <View style={styles.row}>
                  <View style={styles.grow}>
                    <Text style={styles.label}>{name}</Text>
                    <Text style={styles.muted}>
                      {details(group.item, group.available, group.total)}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityLabel={`${t("equipment.remove")} ${name}`}
                    accessibilityRole="button"
                    disabled={disabled}
                    onPress={() => {
                      draft.setIncludedGroups((previous) =>
                        previous.filter((id) => id !== group.id)
                      );
                      draft.setDraft(removeContainerGroup(selected, group));
                    }}
                    style={({ pressed }) => [
                      styles.link,
                      pressed && styles.dim
                    ]}
                  >
                    <Text style={styles.linkText}>{t("equipment.remove")}</Text>
                  </Pressable>
                </View>
                {max > 0 ? (
                  <View style={styles.row}>
                    <Text style={[styles.body, styles.grow]}>
                      {t(
                        labeled.length
                          ? "brewInventory.unlabeledCount"
                          : "equipment.quantityAssigned"
                      )}
                    </Text>
                    <View
                      accessible
                      accessibilityActions={[
                        { name: "increment" },
                        { name: "decrement" }
                      ]}
                      accessibilityLabel={t("brewInventory.containerCount", {
                        name
                      })}
                      accessibilityRole="adjustable"
                      accessibilityValue={{
                        min: 0,
                        max,
                        now: count,
                        text: String(count)
                      }}
                      onAccessibilityAction={({ nativeEvent }) => {
                        if (!disabled)
                          setCount(
                            count +
                              (nativeEvent.actionName === "increment" ? 1 : -1)
                          );
                      }}
                      style={styles.stepper}
                    >
                      <Pressable
                        disabled={disabled || count <= 0}
                        onPress={() => setCount(count - 1)}
                        style={({ pressed }) => [
                          styles.step,
                          (pressed || disabled || count <= 0) && styles.dim
                        ]}
                      >
                        <Text style={styles.stepText}>−</Text>
                      </Pressable>
                      <Text style={styles.count}>{count}</Text>
                      <Pressable
                        disabled={disabled || count >= max}
                        onPress={() => setCount(count + 1)}
                        style={({ pressed }) => [
                          styles.step,
                          (pressed || disabled || count >= max) && styles.dim
                        ]}
                      >
                        <Text style={styles.stepText}>+</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
                {labeled.length ? (
                  <View style={styles.gap}>
                    <Text style={styles.muted}>
                      {t("equipment.optionalLabels")}
                    </Text>
                    {labeled.map((unit) => {
                      const checked = selected.includes(unit.id);
                      return (
                        <Pressable
                          key={unit.id}
                          accessibilityRole="checkbox"
                          accessibilityState={{ checked, disabled }}
                          disabled={disabled}
                          onPress={() => {
                            draft.include(group.id);
                            draft.setDraft(
                              toggleContainerUnit(selected, unit.id, !checked)
                            );
                          }}
                          style={({ pressed }) => [
                            styles.checkRow,
                            pressed && styles.dim
                          ]}
                        >
                          <View
                            style={[
                              styles.checkbox,
                              checked && styles.checkboxOn
                            ]}
                          >
                            {checked ? (
                              <Text style={styles.checkMark}>✓</Text>
                            ) : null}
                          </View>
                          <Text style={[styles.body, styles.grow]}>
                            {unit.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            );
          })}
          {addable.length ? (
            <View style={styles.gap}>
              <Text style={styles.label}>
                {t("brewInventory.addContainer")}
              </Text>
              {addable.map((group) => (
                <Pressable
                  key={group.id}
                  accessibilityRole="button"
                  disabled={disabled}
                  onPress={() => {
                    const ids = addContainerGroup(selected, group, brewId);
                    if (ids.length > selected.length) draft.setDraft(ids);
                  }}
                  style={({ pressed }) => [
                    styles.option,
                    pressed && styles.dim
                  ]}
                >
                  <Text style={styles.label}>{group.item.name}</Text>
                  <Text style={styles.muted}>
                    {details(group.item, group.available, group.total)}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </>
      )}
      {stageHint ? (
        <Text style={styles.muted}>
          {t("brewInventory.containerStageHint")}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * The web's BrewVessels on brew detail: the brew's containers, changing them
 * within the current stage, their history and a link to equipment.
 */
export function BrewContainers({
  brewId,
  stage,
  completed
}: {
  brewId: string;
  stage: BrewStage;
  completed: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const api = useApiClient();
  const queryClient = useQueryClient();
  const { session } = useSession();
  const data = useBrewContainerData(brewId);
  const draft = useContainerDraft(brewId, data);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  async function save() {
    const containers = draft.change();
    if (!containers || saving) return;
    setSaving(true);
    setError(null);
    try {
      await saveBrewContainers(api, queryClient, session?.id, brewId, {
        stage,
        containers
      });
      draft.reset();
    } catch (cause) {
      setError(t(containerErrorKey(cause)));
    } finally {
      setSaving(false);
    }
  }

  if (data.pending) return null;

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>
        {t("brewInventory.vessels")}
      </Text>
      {!data.online ? (
        <Text style={styles.muted}>{t("mobileBrews.containers.offline")}</Text>
      ) : data.inventoryError ? (
        <Button label={t("mobileBrews.retry")} onPress={data.retry} />
      ) : !data.canManage ? (
        // Premium is not purchasable on Mobile: no prices or upgrade links.
        <Text style={styles.muted}>{t("mobileBrews.containers.premium")}</Text>
      ) : (
        <>
          {!completed ? (
            <ContainerEditor
              brewId={brewId}
              data={data}
              draft={draft}
              disabled={saving}
            />
          ) : null}
          {draft.changePending && !completed ? (
            <Button
              busy={saving}
              disabled={saving}
              label={t("brewInventory.saveContainers")}
              onPress={() => void save()}
              primary
            />
          ) : null}
          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: historyOpen }}
            onPress={() => setHistoryOpen(!historyOpen)}
            style={({ pressed }) => [
              styles.row,
              styles.toggle,
              pressed && styles.dim
            ]}
          >
            <Text style={[styles.label, styles.grow]}>
              {t("brewInventory.vesselHistory")}
            </Text>
            <DisclosureIcon open={historyOpen} />
          </Pressable>
          {historyOpen ? (
            <View style={styles.gap}>
              <Pressable
                accessibilityRole="link"
                onPress={() => router.push("/inventory/equipment")}
                style={({ pressed }) => pressed && styles.dim}
              >
                <Text style={styles.linkText}>
                  {t("brewInventory.manageEquipment")}
                </Text>
              </Pressable>
              {data.events.map((event, index) => (
                <View
                  key={event.id}
                  accessible
                  style={[styles.event, index > 0 && styles.divider]}
                >
                  <Text style={styles.body}>
                    {t(`brewInventory.vesselEvents.${event.action}`, {
                      name: event.equipment_name,
                      quantity: event.quantity
                    })}
                  </Text>
                  <Text style={styles.muted}>
                    {new Intl.DateTimeFormat(i18n.language, {
                      dateStyle: "medium",
                      timeStyle: "short"
                    }).format(new Date(event.created_at))}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      gap: spacing.md,
      padding: spacing.lg
    },
    heading: {
      color: colors.text,
      fontSize: typography.size.action,
      fontWeight: typography.weight.bold
    },
    box: {
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      gap: spacing.sm,
      padding: spacing.md
    },
    group: {
      backgroundColor: colors.background,
      borderRadius: radii.md,
      gap: spacing.sm,
      padding: spacing.md
    },
    option: {
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      gap: spacing.xs,
      minHeight: 44,
      justifyContent: "center",
      padding: spacing.md
    },
    row: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
    gap: { gap: spacing.sm },
    grow: { flex: 1 },
    label: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    body: { color: colors.text, fontSize: typography.size.body },
    muted: { color: colors.textMuted, fontSize: typography.size.caption },
    error: { color: colors.error, fontSize: typography.size.body },
    link: {
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: spacing.sm
    },
    linkText: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold,
      textDecorationLine: "underline"
    },
    toggle: { minHeight: 44 },
    stepper: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      flexDirection: "row"
    },
    step: {
      alignItems: "center",
      justifyContent: "center",
      minHeight: 44,
      minWidth: 44
    },
    stepText: {
      color: colors.text,
      fontSize: typography.size.action,
      fontWeight: typography.weight.bold
    },
    count: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold,
      minWidth: 28,
      textAlign: "center"
    },
    checkRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.sm,
      minHeight: 44
    },
    checkbox: {
      alignItems: "center",
      borderColor: colors.accent,
      borderRadius: radii.sm,
      borderWidth: 2,
      height: 24,
      justifyContent: "center",
      width: 24
    },
    checkboxOn: { backgroundColor: colors.accent },
    checkMark: { color: colors.onAccent, fontWeight: typography.weight.bold },
    event: { gap: spacing.xs, paddingVertical: spacing.sm },
    divider: { borderTopColor: colors.border, borderTopWidth: 1 },
    dim: { opacity: 0.45 }
  });
}
