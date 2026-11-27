import { router } from "expo-router";
import { type ReactNode, useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import type { BrewResponse } from "@meadtools/api-contract";
import type { BrewStage } from "@meadtools/brew-domain";
import { getBrewItemKey } from "@meadtools/brew-domain/planned-additions";
import { stageMoveDecision, trackerStage } from "@meadtools/brew-domain/stage-flow";
import { L_TO_VOLUME, type VolumeUnit } from "@meadtools/core/recipe";
import { colorThemes, radii, spacing, typography } from "@meadtools/design-tokens";

import { useThemeColors } from "@/hooks/useThemeColors";
import { useBrewEntryOutbox } from "@/outbox/entry-outbox-provider";
import type { BrewEntryOutboxRecord, EnqueueEntryInput } from "@/outbox/entry-outbox-record";
import { buildStageChangeInput, stageContextFor } from "@/outbox/stage-change";

import {
  goFermNotUsedInput,
  missingIngredientInputs,
  recipeNoteInput,
  stagePanelData,
  type LoggedStatus
} from "./stage-panel-data";

type Props = {
  brew: BrewResponse;
  /** The brew's stage, counting a stage change queued on this device. */
  stage: BrewStage;
  records: readonly BrewEntryOutboxRecord[];
  name: string;
};

const STABILIZER_TYPES = { kmeta: "kMeta", nameta: "naMeta" } as const;

/**
 * The web tracker's Planned and Primary stage panels on Mobile: the grab list
 * before primary starts, and primary's focus, planned items and their logged
 * state. Other stages show nothing here yet.
 */
export function StagePanel({ brew, stage, records, name }: Props) {
  const tracker = trackerStage(stage);
  if (tracker === "PLANNED") return <PlannedPanel brew={brew} stage={stage} records={records} name={name} />;
  if (tracker === "PRIMARY") return <PrimaryPanel brew={brew} stage={stage} records={records} name={name} />;
  return null;
}

function usePanelTools() {
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const { t, i18n } = useTranslation();
  const formatter = (digits: number) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: digits });
  return {
    colors,
    styles,
    t,
    number: (value: number | null | undefined, digits = 2) =>
      typeof value === "number" && Number.isFinite(value) ? formatter(digits).format(value) : "—",
    gravity: (value: number | null | undefined) =>
      typeof value === "number" && Number.isFinite(value)
        ? new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(value)
        : "—",
    /** A recipe or catalog item name, translated where the web translates it. */
    itemLabel: (itemName: string) => {
      const key = getBrewItemKey(itemName);
      return key ? t(key, { defaultValue: itemName }) : itemName;
    },
    unit: (unit: string) => t(`units.${unit}`, { defaultValue: unit })
  };
}

function PlannedPanel({ brew, stage, records }: Props) {
  const { styles, t, number, itemLabel } = usePanelTools();
  const outbox = useBrewEntryOutbox();
  const [saving, setSaving] = useState(false);
  const data = useMemo(() => stagePanelData(brew, records), [brew, records]);
  const { planned } = data;
  const canStart = stageMoveDecision("PRIMARY", stage, stageContextFor(brew, records)).allowed;

  function startPrimary() {
    Alert.alert(
      t("mobileBrews.changeStage.confirmTitle", { stage: t("brewStage.PRIMARY") }),
      t("mobileBrews.changeStage.confirmBody"),
      [
        { text: t("mobileBrews.changeStage.cancel"), style: "cancel" },
        {
          text: t("mobileBrews.changeStage.confirm"),
          onPress: () => {
            setSaving(true);
            void outbox
              ?.enqueue(buildStageChangeInput({ brewId: brew.id, to: "PRIMARY", from: stage, measuredAt: new Date() }))
              .finally(() => setSaving(false));
          }
        }
      ]
    );
  }

  return (
    <View style={styles.card}>
      {!planned.hasRecipe ? (
        <View style={styles.notice}>
          <Text style={styles.label}>{t("brews.planned.linkRecipeTitle")}</Text>
          <Text style={styles.body}>{t("brews.planned.linkRecipeRequiredHelp")}</Text>
          <Text style={styles.muted}>{t("mobileBrews.stagePanel.linkOnWeb")}</Text>
        </View>
      ) : null}
      {outbox && canStart ? (
        <ActionButton label={t("brews.actions.startPrimary")} onPress={startPrimary} disabled={saving} primary />
      ) : null}

      <Text accessibilityRole="header" style={styles.heading}>{t("brews.planned.grabList")}</Text>
      {planned.primaryList.length ? (
        planned.primaryList.map((item) => (
          <ItemRow key={item.line.lineId} title={itemLabel(item.name)} detail={item.secondary ? `${t("brews.planned.altAmount")}: ${item.secondary}` : null} amount={item.primary ?? "—"} />
        ))
      ) : (
        <Text style={styles.muted}>
          {t(planned.hasRecipe ? "brews.planned.noGrabItems" : "brews.planned.noManualGrabItems")}
        </Text>
      )}

      {planned.hasRecipe && planned.yeast ? (
        <InfoBlock
          title={t("brews.planned.yeast")}
          rows={[
            [t("yeastStrain"), planned.yeast.name || "—"],
            [t("brews.planned.yeastAmount"), planned.yeast.plannedAmountG != null ? `${number(planned.yeast.plannedAmountG)} g` : "—"],
            [t("Go-Ferm"), planned.yeast.goFermGrams != null ? `${number(planned.yeast.goFermGrams)} g` : t("none")],
            [t("brews.planned.goFermWater"), planned.yeast.goFermWaterMl != null ? `${number(planned.yeast.goFermWaterMl)} mL` : t("none")]
          ]}
        />
      ) : null}
      {planned.hasRecipe && planned.nutrients ? (
        <InfoBlock
          title={t("brews.planned.nutrients")}
          rows={[
            [t("nuteLabels.targetYAN"), `${number(planned.nutrients.targetYanPpm, 0)} ppm`],
            [t("brews.planned.additions"), String(planned.nutrients.numberOfAdditions)],
            ...planned.nutrients.totals.map((row): [string, string] => [
              itemLabel(row.label),
              t("mobileBrews.stagePanel.nutrientTotal", { total: number(row.total), each: number(row.perAddition) })
            ])
          ]}
        />
      ) : null}
      {planned.hasRecipe && planned.stabilizers ? (
        <InfoBlock
          title={t("stabilizers.label")}
          rows={[
            [t("type"), t(STABILIZER_TYPES[planned.stabilizers.type])],
            [t("pH"), planned.stabilizers.takingPh ? planned.stabilizers.phReading || "—" : t("brews.planned.phNotTracked")],
            [
              t(STABILIZER_TYPES[planned.stabilizers.type]),
              `${number(planned.stabilizers.sulfiteGrams, 3)} g ${t("accountPage.or")} ${number(planned.stabilizers.campdenTablets)} ${t("campden")}`
            ],
            [t("sorbate"), `${number(planned.stabilizers.sorbateGrams)} g`]
          ]}
        />
      ) : null}
      {planned.hasRecipe && planned.additiveList.length ? (
        <>
          <Text accessibilityRole="header" style={styles.heading}>{t("brews.planned.additives")}</Text>
          {planned.additiveList.map((item) => (
            <ItemRow key={item.line.lineId} title={itemLabel(item.name)} amount={item.amount ?? "—"} />
          ))}
        </>
      ) : null}
      {planned.hasRecipe && planned.secondaryList.length ? (
        <>
          <Text accessibilityRole="header" style={styles.heading}>{t("brews.planned.secondaryIngredients")}</Text>
          {planned.secondaryList.map((item) => (
            <ItemRow key={item.line.lineId} title={itemLabel(item.name)} detail={item.secondary ? `${t("brews.planned.altAmount")}: ${item.secondary}` : null} amount={item.primary ?? "—"} />
          ))}
        </>
      ) : null}
    </View>
  );
}

function PrimaryPanel({ brew, stage, records, name }: Props) {
  const { styles, t, number, gravity, itemLabel, unit } = usePanelTools();
  const outbox = useBrewEntryOutbox();
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({ yeast: true, ingredients: true });
  const data = useMemo(() => stagePanelData(brew, records), [brew, records]);
  const state = data.primary;
  const translate = (key: string, fallback: string) => t(key, { defaultValue: fallback });

  const volume = (liters: number | null | undefined) =>
    typeof liters === "number" && Number.isFinite(liters) && liters > 0
      ? `${number(liters * L_TO_VOLUME[data.volumeUnit as VolumeUnit])} ${unit(data.volumeUnit)}`
      : "—";
  const amount = (addition: { amount: number | null; unit: string | null } | null) =>
    addition && typeof addition.amount === "number" ? [number(addition.amount), addition.unit && unit(addition.unit)].filter(Boolean).join(" ") : null;

  const entry = { brewId: brew.id, name, stage };
  const openEntry = (params: Record<string, string>) => router.push({ pathname: "/add-entry", params: { ...entry, ...params } });
  const openPlanned = (row: string, extra: Record<string, string> = {}) =>
    openEntry({ type: "ADDITION", planned: "1", row, ...extra });

  async function enqueue(inputs: (EnqueueEntryInput | null)[]) {
    const ready = inputs.filter((input): input is EnqueueEntryInput => input !== null);
    if (!outbox || !ready.length) return;
    setSaving(true);
    try {
      await outbox.enqueueAll(ready);
    } finally {
      setSaving(false);
    }
  }

  const blockReason = state.nutrientBlock
    ? t({ needOg: "brews.primary.nutrientsNeedOg", needYeast: "brews.primary.nutrientsNeedYeast", needGoFerm: "brews.primary.nutrientsNeedGoFermDecision" }[state.nutrientBlock])
    : null;
  const disabled = !outbox || saving;

  function statusLabel(status: LoggedStatus) {
    return status === "queued" ? t("mobileBrews.plannedAdditions.queued") : t("brews.primary.logged");
  }

  function section(id: string, title: string, children: ReactNode) {
    const expanded = open[id] ?? false;
    return (
      <View style={styles.section}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() => setOpen((current) => ({ ...current, [id]: !expanded }))}
          style={({ pressed }) => [styles.sectionHeader, pressed && styles.pressed]}
        >
          <Text style={styles.heading}>{title}</Text>
          <Text style={styles.muted}>{expanded ? "▾" : "▸"}</Text>
        </Pressable>
        {expanded ? <View style={styles.sectionBody}>{children}</View> : null}
      </View>
    );
  }

  const focusKey = {
    pitch: "brews.primary.focusPitch",
    nutrients: "brews.primary.focusNutrients",
    fg: "brews.primary.focusFg",
    transfer: "brews.primary.focusTransfer",
    ready: "brews.primary.focusReady"
  }[state.focus];

  return (
    <View style={styles.card}>
      <View style={styles.tiles}>
        <Tile
          label={t("brews.primary.og")}
          value={state.hasLoggedOg ? gravity(state.loggedOg) : state.suggestedOg && state.suggestedOg > 1 ? t("brews.primary.suggestedOgAvailable") : "—"}
          warn={!state.hasLoggedOg || state.ogDiffersFromSuggestion}
        />
        <Tile label={t("brews.primary.fg")} value={gravity(state.finalGravity)} warn={!state.hasLoggedFg || state.fgOutsideEstimate} />
        <Tile label={t("brews.primary.currentVolume")} value={volume(brew.current_volume_liters)} warn={!state.hasCurrentVolume} />
        <Tile label={t("brews.primary.yeast")} value={state.yeast.logged?.name ?? "—"} warn={!state.hasLoggedYeast} />
      </View>

      {state.plannedTransfer ? (
        <View style={styles.notice}>
          <Text style={styles.label}>
            {`${t("brews.primary.plannedTransferVolume")}: ${volume(state.plannedTransfer.liters)} · ${number(state.plannedTransfer.lossPercentage)}%`}
          </Text>
          <Text style={styles.muted}>{t("brews.primary.lossDisclaimer")}</Text>
          {state.hasCurrentVolume ? <Text style={styles.muted}>{t("brews.primary.measuredVolumeUsed")}</Text> : null}
        </View>
      ) : null}

      <View style={styles.notice}>
        <Text accessibilityRole="header" style={styles.label}>{t(focusKey)}</Text>
        <Text style={styles.muted}>{t("brews.primary.workflowHint")}</Text>
        {outbox ? (
          <View style={styles.actions}>
            {state.missingIngredients.length > 0 ? (
              <ActionButton label={t("brews.primary.logMissingIngredients")} disabled={disabled}
                onPress={() => void enqueue(missingIngredientInputs(brew, records, translate, new Date()))} />
            ) : null}
            {state.pitchPending && !state.hasNutrientBasis ? (
              <ActionButton primary label={t("brews.actions.logOg")} onPress={() => openEntry({ type: "GRAVITY", role: "OG", unit: brew.gravity_unit_preference })} />
            ) : null}
            {state.pitchPending && !state.hasLoggedYeast ? (
              <ActionButton primary label={t("brews.actions.logYeast")} onPress={() => openPlanned("yeast")} />
            ) : null}
            {state.pitchPending && state.hasPlannedGoFerm && !state.hasLoggedGoFerm ? (
              <ActionButton primary label={t("brews.actions.logGoFerm")} onPress={() => openPlanned("go-ferm")} />
            ) : null}
            {state.nutrientsPending && state.nextNutrient ? (
              <ActionButton primary label={t("brews.primary.logNextNutrient")} disabled={Boolean(blockReason)}
                onPress={() => openPlanned(`nutrient:${state.nextNutrient!.index}`)} />
            ) : null}
            {state.fgPending ? (
              <ActionButton primary label={t("brews.actions.logFg")} onPress={() => openEntry({ type: "GRAVITY", role: "FG", unit: brew.gravity_unit_preference })} />
            ) : null}
            {state.transferPending ? (
              <ActionButton primary label={t("brews.actions.logSecondaryVolume")} onPress={() => openEntry({ type: "VOLUME" })} />
            ) : null}
            <ActionButton label={t("brews.moveToSecondary")}
              onPress={() => router.push({ pathname: "/change-stage", params: { brewId: brew.id, name } })} />
            {state.hasLoggedOg ? (
              <ActionButton label={t("brews.actions.logReading")} onPress={() => openEntry({ type: "GRAVITY", unit: brew.gravity_unit_preference })} />
            ) : null}
          </View>
        ) : null}
      </View>

      {state.fgOutsideEstimate ? (
        <Text style={[styles.notice, styles.warn, styles.body]}>
          {`${t("brews.warn.finalGravityEstimateMismatchWithValues")} ${t("brews.primary.estimatedFg")}: ${gravity(state.estimatedFg)}, ${t("brews.primary.loggedFg")}: ${gravity(state.finalGravity)}.`}
        </Text>
      ) : null}
      {state.ogDiffersFromSuggestion ? (
        <Text style={[styles.notice, styles.warn, styles.body]}>
          {`${t("brews.primary.ogDiffersFromSuggestion")} ${t("brews.primary.suggestedOg")}: ${gravity(state.suggestedOg)}, ${t("brews.primary.loggedOg")}: ${gravity(state.chosenOg)}.`}
        </Text>
      ) : null}

      {section(
        "yeast",
        `${t("brews.primary.yeast")} · ${t(state.hasLoggedYeast ? "brews.primary.logged" : "brews.primary.required")}`,
        <>
          {state.yeast.planned || state.yeast.logged ? (
            <WorkRow
              title={state.yeast.name ? itemLabel(state.yeast.name) : t("brews.primary.yeast")}
              amount={state.yeast.amount ? `${number(state.yeast.amount.value)} ${unit(state.yeast.amount.unit)}` : null}
              status={data.status(state.yeast.logged?.entryId)}
              statusLabel={statusLabel}
              actionLabel={t("brews.primary.log")}
              disabled={!outbox}
              onLog={() => openPlanned("yeast")}
            />
          ) : null}
          {state.goFerm ? (
            <WorkRow
              title={state.goFerm.logged?.name ? itemLabel(state.goFerm.logged.name) : t("brews.primary.goFerm")}
              detail={
                state.goFerm.logged && !state.goFerm.used
                  ? t("brews.primary.goFermNotUsed")
                  : `${number(state.goFerm.loggedWaterMl ?? state.goFerm.waterMl, 0)} mL ${t("water")}`
              }
              amount={
                state.goFerm.logged && !state.goFerm.used
                  ? "0 g"
                  : amount(state.goFerm.logged) ?? `${number(state.goFerm.amount)} g`
              }
              status={data.status(state.goFerm.logged?.entryId)}
              statusLabel={statusLabel}
              actionLabel={t("brews.primary.log")}
              disabled={!outbox}
              onLog={() => openPlanned("go-ferm")}
            />
          ) : null}
          {state.goFerm && !state.hasLoggedGoFerm && outbox ? (
            <ActionButton label={t("brews.primary.markGoFermNotUsed")} disabled={disabled}
              onPress={() => void enqueue([goFermNotUsedInput(brew, records, translate, new Date())])} />
          ) : null}
          {!state.hasLoggedYeast && outbox ? (
            <ActionButton
              label={t(state.yeast.planned ? "brews.primary.logDifferentYeast" : "brews.actions.logYeast")}
              onPress={() => openPlanned("yeast", state.yeast.planned ? { manualYeast: "1" } : {})}
            />
          ) : null}
        </>
      )}

      {section(
        "ingredients",
        `${t("brews.primary.ingredients")} · ${state.ingredientsDone}/${state.ingredients.length}`,
        <>
          {outbox ? (
            <ActionButton label={t("brews.primary.logMissing")} disabled={disabled || state.missingIngredients.length === 0}
              onPress={() => void enqueue(missingIngredientInputs(brew, records, translate, new Date()))} />
          ) : null}
          {state.ingredients.length ? state.ingredients.map((item) => (
            <WorkRow
              key={item.id}
              title={itemLabel(item.name)}
              detail={item.secondary ? `${t("brews.planned.altAmount")}: ${item.secondary}` : null}
              amount={amount(item.logged) ?? item.primary}
              status={item.isLogged ? data.status(item.logged?.entryId) : null}
              statusLabel={statusLabel}
              actionLabel={t("brews.primary.log")}
              disabled={!outbox}
              onLog={() => openPlanned(`ingredient:${item.id}`)}
            />
          )) : <Text style={styles.muted}>{t("brews.primary.noPrimaryIngredients")}</Text>}
        </>
      )}

      {section(
        "additives",
        `${t("brews.primary.additives")} · ${state.additivesDone}/${state.additives.length}`,
        state.additives.length ? state.additives.map((item) => (
          <WorkRow
            key={item.id}
            title={itemLabel(item.name)}
            amount={amount(item.logged) ?? item.amount}
            status={item.isLogged ? data.status(item.logged?.entryId) : null}
            statusLabel={statusLabel}
            actionLabel={t("brews.primary.log")}
            disabled={!outbox}
            onLog={() => openPlanned(`additive:${item.id}`)}
          />
        )) : <Text style={styles.muted}>{t("brews.primary.noAdditives")}</Text>
      )}

      {section(
        "nutrients",
        `${t("brews.primary.nutrients")} · ${state.nutrientsDone}/${state.nutrients.length}`,
        state.nutrients.length ? (
          <>
            <Text style={styles.muted}>{t("brews.primary.nutrientsRecipeBuilderNotice")}</Text>
            {state.nutrientsUsingPlannedIngredients ? (
              <Text style={[styles.notice, styles.warn, styles.muted]}>{t("brews.primary.nutrientsUsingPlannedIngredients")}</Text>
            ) : null}
            {state.nutrientsRemainingAfterPlan ? (
              <Text style={[styles.notice, styles.warn, styles.muted]}>{t("brews.primary.nutrientsRemainingAfterPlan")}</Text>
            ) : null}
            {state.nutrients.map((row) => (
              <WorkRow
                key={row.index}
                title={t("brews.primary.nutrientAddition", { index: row.index })}
                detail={row.components.map((item) => `${itemLabel(item.name)}: ${number(item.amount)} ${unit(item.unit)}`).join(", ")}
                amount={`${number(row.total)} g`}
                status={row.isLogged ? data.status(row.logged?.entryId) ?? "logged" : null}
                statusLabel={statusLabel}
                actionLabel={t("brews.primary.log")}
                disabled={!outbox || Boolean(blockReason)}
                disabledReason={blockReason}
                onLog={() => openPlanned(`nutrient:${row.index}`)}
              />
            ))}
          </>
        ) : <Text style={styles.muted}>{t("brews.primary.noNutrients")}</Text>
      )}

      {section(
        "notes",
        `${t("brews.primary.recipeNotes")} · ${state.notesDone}/${state.notes.length}`,
        state.notes.length ? state.notes.map((item) => (
          <WorkRow
            key={item.id}
            title={item.text}
            status={item.isLogged ? data.noteStatus(item.id) : null}
            statusLabel={statusLabel}
            actionLabel={t("brews.primary.addNote")}
            disabled={disabled}
            onLog={() => Alert.alert(t("brews.primary.recipeNoteTitle"), item.text, [
              { text: t("mobileBrews.changeStage.cancel"), style: "cancel" },
              { text: t("brews.primary.addNote"), onPress: () => void enqueue([recipeNoteInput(brew.id, item, new Date())]) }
            ])}
          />
        )) : <Text style={styles.muted}>{t("brews.primary.noRecipeNotes")}</Text>
      )}
    </View>
  );
}

function Tile({ label, value, warn }: { label: string; value: string; warn: boolean }) {
  const { styles } = usePanelTools();
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={[styles.tileValue, warn && styles.warnText]}>{value}</Text>
    </View>
  );
}

function ItemRow({ title, detail, amount }: { title: string; detail?: string | null; amount: string }) {
  const { styles } = usePanelTools();
  return (
    <View style={styles.row}>
      <View style={styles.grow}>
        <Text style={styles.rowTitle}>{title}</Text>
        {detail ? <Text style={styles.muted}>{detail}</Text> : null}
      </View>
      <Text style={styles.rowAmount}>{amount}</Text>
    </View>
  );
}

function InfoBlock({ title, rows }: { title: string; rows: [string, string][] }) {
  const { styles } = usePanelTools();
  return (
    <View style={styles.notice}>
      <Text accessibilityRole="header" style={styles.label}>{title}</Text>
      {rows.map(([label, value]) => (
        <View key={label} style={styles.infoRow}>
          <Text style={[styles.muted, styles.grow]}>{label}</Text>
          <Text style={styles.infoValue}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

function WorkRow({
  title,
  detail,
  amount,
  status,
  statusLabel,
  actionLabel,
  disabled,
  disabledReason,
  onLog
}: {
  title: string;
  detail?: string | null;
  amount?: string | null;
  status: LoggedStatus;
  statusLabel: (status: LoggedStatus) => string;
  actionLabel: string;
  disabled: boolean;
  disabledReason?: string | null;
  onLog: () => void;
}) {
  const { styles } = usePanelTools();
  return (
    <View style={[styles.row, status && styles.rowDone]}>
      <View style={styles.grow}>
        <Text style={styles.rowTitle}>{title}</Text>
        {detail ? <Text style={styles.muted}>{detail}</Text> : null}
        {!status && disabled && disabledReason ? <Text style={styles.muted}>{disabledReason}</Text> : null}
      </View>
      <View style={styles.rowEnd}>
        {amount ? <Text style={styles.rowAmount}>{amount}</Text> : null}
        {status ? (
          <Text style={styles.muted}>{statusLabel(status)}</Text>
        ) : (
          <Pressable
            accessibilityLabel={`${actionLabel}, ${title}`}
            accessibilityRole="button"
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={onLog}
            style={({ pressed }) => [styles.smallButton, disabled && styles.disabled, pressed && styles.pressed]}
          >
            <Text style={styles.smallButtonText}>{actionLabel}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

function ActionButton({ label, onPress, disabled, primary }: { label: string; onPress: () => void; disabled?: boolean; primary?: boolean }) {
  const { styles } = usePanelTools();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.actionButton, primary && styles.actionPrimary, disabled && styles.disabled, pressed && styles.pressed]}
    >
      <Text style={[styles.actionText, primary && styles.actionPrimaryText]}>{label}</Text>
    </Pressable>
  );
}

function createStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    card: {
      borderColor: colors.border,
      borderRadius: radii.lg,
      borderWidth: 1,
      backgroundColor: colors.surface,
      gap: spacing.md,
      padding: spacing.lg
    },
    heading: { color: colors.text, flex: 1, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    label: { color: colors.text, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    body: { color: colors.text, fontSize: typography.size.body },
    muted: { color: colors.textMuted, fontSize: typography.size.caption },
    notice: { borderColor: colors.border, borderRadius: radii.md, borderWidth: 1, gap: spacing.xs, padding: spacing.md },
    warn: { borderColor: colors.warning },
    warnText: { color: colors.warning },
    tiles: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    tile: { borderColor: colors.border, borderRadius: radii.md, borderWidth: 1, flexBasis: "45%", flexGrow: 1, gap: spacing.xs, padding: spacing.md },
    tileLabel: { color: colors.textMuted, fontSize: typography.size.caption, textTransform: "uppercase" },
    tileValue: { color: colors.text, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm },
    actionButton: {
      alignItems: "center",
      borderColor: colors.accent,
      borderRadius: radii.md,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: spacing.lg
    },
    actionPrimary: { backgroundColor: colors.accent },
    actionText: { color: colors.text, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    actionPrimaryText: { color: colors.background },
    section: { borderColor: colors.border, borderTopWidth: 1, gap: spacing.sm, paddingTop: spacing.sm },
    sectionHeader: { alignItems: "center", flexDirection: "row", gap: spacing.md, minHeight: 44 },
    sectionBody: { gap: spacing.sm },
    row: {
      alignItems: "center",
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      flexDirection: "row",
      gap: spacing.md,
      padding: spacing.md
    },
    rowDone: { opacity: 0.7 },
    rowTitle: { color: colors.text, fontSize: typography.size.body, fontWeight: typography.weight.bold },
    rowAmount: { color: colors.textMuted, fontSize: typography.size.caption },
    rowEnd: { alignItems: "flex-end", gap: spacing.xs },
    grow: { flex: 1 },
    infoRow: { flexDirection: "row", gap: spacing.md },
    infoValue: { color: colors.text, flexShrink: 1, fontSize: typography.size.caption, fontWeight: typography.weight.bold, textAlign: "right" },
    smallButton: {
      alignItems: "center",
      borderColor: colors.accent,
      borderRadius: radii.md,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 44,
      minWidth: 64,
      paddingHorizontal: spacing.md
    },
    smallButtonText: { color: colors.text, fontSize: typography.size.caption, fontWeight: typography.weight.bold },
    disabled: { opacity: 0.4 },
    pressed: { opacity: 0.6 }
  });
}
