import { router } from "expo-router";
import { type ReactNode, useMemo, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import type { BrewResponse } from "@meadtools/api-contract";
import type { BrewStage } from "@meadtools/brew-domain";
import { getBrewItemKey } from "@meadtools/brew-domain/planned-additions";
import {
  stageMoveDecision,
  trackerStage
} from "@meadtools/brew-domain/stage-flow";
import { L_TO_VOLUME, type VolumeUnit } from "@meadtools/core/recipe";
import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";

import { Button } from "@/components/button";
import { DisclosureIcon } from "@/components/disclosure-icon";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";

import { roundAmountText } from "./display-amount";
import { useBrewEntryOutbox } from "@/outbox/entry-outbox-provider";
import type {
  BrewEntryOutboxRecord,
  EnqueueEntryInput
} from "@/outbox/entry-outbox-record";
import { buildStageChangeInput, stageContextFor } from "@/outbox/stage-change";
import {
  useNutrientReminderOffer,
  useNutrientRows
} from "@/reminders/use-nutrient-reminders";

import {
  goFermNotUsedInput,
  missingAdditiveInputs,
  missingIngredientInputs,
  missingSecondaryInputs,
  recipeNoteInput,
  scaledSuggestions,
  secondaryNoteInput,
  stagePanelData,
  supplementalStabilizerInputs,
  type LoggedStatus
} from "./stage-panel-data";
import { numberFormat } from "@/number-format";

type Props = {
  brew: BrewResponse;
  /** The brew's stage, counting a stage change queued on this device. */
  stage: BrewStage;
  records: readonly BrewEntryOutboxRecord[];
  name: string;
};

const STABILIZER_TYPES = { kmeta: "kMeta", nameta: "naMeta" } as const;

/**
 * The web tracker's stage panels on Mobile: what to do in the brew's current
 * stage, its planned items and their logged state.
 */
export function StagePanel({ brew, stage, records, name }: Props) {
  const props = { brew, stage, records, name };
  switch (trackerStage(stage)) {
    case "PLANNED":
      return <PlannedPanel {...props} />;
    case "PRIMARY":
      return <PrimaryPanel {...props} />;
    case "SECONDARY":
      return <SecondaryPanel {...props} />;
    case "BULK_AGE":
      return <BulkAgePanel {...props} />;
    case "PACKAGED":
      return <PackagedPanel {...props} />;
    case "COMPLETE":
      return <CompletePanel {...props} />;
  }
}

function usePanelTools() {
  const { colors } = useThemeColors();
  const styles = createStyles(colors);
  const { t, i18n } = useTranslation();
  const formatter = (digits: number) =>
    numberFormat(i18n.language, { maximumFractionDigits: digits });
  return {
    colors,
    styles,
    t,
    number: (value: number | null | undefined, digits = 2) =>
      typeof value === "number" && Number.isFinite(value)
        ? formatter(digits).format(value)
        : "—",
    gravity: (value: number | null | undefined) =>
      typeof value === "number" && Number.isFinite(value)
        ? numberFormat(i18n.language, {
            minimumFractionDigits: 3,
            maximumFractionDigits: 3
          }).format(value)
        : "—",
    /** A recipe or catalog item name, translated where the web translates it. */
    itemLabel: (itemName: string) => {
      const key = getBrewItemKey(itemName);
      return key ? t(key, { defaultValue: itemName }) : itemName;
    },
    unit: (unit: string) => t(`units.${unit}`, { defaultValue: unit })
  };
}

/** Asks before several entries are added at once, naming how many. */
function useConfirmLogAll() {
  const { t } = useTranslation();
  return (
    inputs: (EnqueueEntryInput | null)[],
    log: (inputs: (EnqueueEntryInput | null)[]) => void
  ) => {
    const count = inputs.filter(Boolean).length;
    if (!count) return;
    Alert.alert(
      t("mobileBrews.stagePanel.logAllTitle", { count }),
      t("mobileBrews.stagePanel.logAllBody"),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("mobileBrews.stagePanel.logAllConfirm"),
          onPress: () => log(inputs)
        }
      ]
    );
  };
}

function PlannedPanel({ brew, stage, records, name }: Props) {
  const { styles, t, number, itemLabel } = usePanelTools();
  const outbox = useBrewEntryOutbox();
  const nutrientRows = useNutrientRows(brew, records);
  const offerNutrientReminders = useNutrientReminderOffer();
  const [saving, setSaving] = useState(false);
  const data = useMemo(() => stagePanelData(brew, records), [brew, records]);
  const { planned } = data;
  const canStart = stageMoveDecision(
    "PRIMARY",
    stage,
    stageContextFor(brew, records)
  ).allowed;

  function startPrimary() {
    Alert.alert(
      t("mobileBrews.changeStage.confirmTitle", {
        stage: t("brewStage.PRIMARY")
      }),
      t("mobileBrews.changeStage.confirmBody"),
      [
        { text: t("mobileBrews.changeStage.cancel"), style: "cancel" },
        {
          text: t("mobileBrews.changeStage.confirm"),
          onPress: () => {
            setSaving(true);
            const measuredAt = new Date();
            void outbox
              ?.enqueue(
                buildStageChangeInput({
                  brewId: brew.id,
                  to: "PRIMARY",
                  from: stage,
                  measuredAt
                })
              )
              .then(() =>
                offerNutrientReminders({
                  brew,
                  brewName: name,
                  rows: nutrientRows,
                  anchor: measuredAt
                })
              )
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
          <Text style={styles.body}>
            {t("brews.planned.linkRecipeRequiredHelp")}
          </Text>
          <Button
            label={t("mobileHydrometers.lifecycle.linkRecipe")}
            onPress={() =>
              router.push({
                pathname: "/tools/hydrometers/brews/[brewId]",
                params: { brewId: brew.id }
              })
            }
          />
        </View>
      ) : null}
      {outbox && canStart ? (
        <Button
          label={t("brews.actions.startPrimary")}
          onPress={startPrimary}
          disabled={saving}
          primary
        />
      ) : null}

      <Text accessibilityRole="header" style={styles.heading}>
        {t("brews.planned.grabList")}
      </Text>
      {planned.primaryList.length ? (
        planned.primaryList.map((item) => (
          <ItemRow
            key={item.line.lineId}
            title={itemLabel(item.name)}
            detail={
              item.secondary
                ? `${t("brews.planned.altAmount")}: ${item.secondary}`
                : null
            }
            amount={item.primary ?? "—"}
          />
        ))
      ) : (
        <Text style={styles.muted}>
          {t(
            planned.hasRecipe
              ? "brews.planned.noGrabItems"
              : "brews.planned.noManualGrabItems"
          )}
        </Text>
      )}

      {planned.hasRecipe && planned.yeast ? (
        <InfoBlock
          title={t("brews.planned.yeast")}
          rows={[
            [t("yeastStrain"), planned.yeast.name || "—"],
            [
              t("brews.planned.yeastAmount"),
              planned.yeast.plannedAmountG != null
                ? `${number(planned.yeast.plannedAmountG)} g`
                : "—"
            ],
            [
              t("Go-Ferm"),
              planned.yeast.goFermGrams != null
                ? `${number(planned.yeast.goFermGrams)} g`
                : t("none")
            ],
            [
              t("brews.planned.goFermWater"),
              planned.yeast.goFermWaterMl != null
                ? `${number(planned.yeast.goFermWaterMl)} mL`
                : t("none")
            ]
          ]}
        />
      ) : null}
      {planned.hasRecipe && planned.nutrients ? (
        <InfoBlock
          title={t("brews.planned.nutrients")}
          rows={[
            [
              t("nuteLabels.targetYAN"),
              `${number(planned.nutrients.targetYanPpm, 0)} ppm`
            ],
            [
              t("brews.planned.additions"),
              String(planned.nutrients.numberOfAdditions)
            ],
            ...planned.nutrients.totals.map((row): [string, string] => [
              itemLabel(row.label),
              t("mobileBrews.stagePanel.nutrientTotal", {
                total: number(row.total),
                each: number(row.perAddition)
              })
            ])
          ]}
        />
      ) : null}
      {planned.hasRecipe && planned.stabilizers ? (
        <InfoBlock
          title={t("stabilizers.label")}
          rows={[
            [t("type"), t(STABILIZER_TYPES[planned.stabilizers.type])],
            [
              t("pH"),
              planned.stabilizers.takingPh
                ? planned.stabilizers.phReading || "—"
                : t("brews.planned.phNotTracked")
            ],
            [
              t(STABILIZER_TYPES[planned.stabilizers.type]),
              `${number(planned.stabilizers.sulfiteGrams, 3)} g ${t("accountPage.or")} ${number(planned.stabilizers.campdenTablets, 1)} ${t("campden")}`
            ],
            [t("sorbate"), `${number(planned.stabilizers.sorbateGrams)} g`]
          ]}
        />
      ) : null}
      {planned.hasRecipe && planned.additiveList.length ? (
        <>
          <Text accessibilityRole="header" style={styles.heading}>
            {t("brews.planned.additives")}
          </Text>
          {planned.additiveList.map((item) => (
            <ItemRow
              key={item.line.lineId}
              title={itemLabel(item.name)}
              amount={item.amount ?? "—"}
            />
          ))}
        </>
      ) : null}
      {planned.hasRecipe && planned.secondaryList.length ? (
        <>
          <Text accessibilityRole="header" style={styles.heading}>
            {t("brews.planned.secondaryIngredients")}
          </Text>
          {planned.secondaryList.map((item) => (
            <ItemRow
              key={item.line.lineId}
              title={itemLabel(item.name)}
              detail={
                item.secondary
                  ? `${t("brews.planned.altAmount")}: ${item.secondary}`
                  : null
              }
              amount={item.primary ?? "—"}
            />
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
  const [open, setOpen] = useState<Record<string, boolean>>({
    yeast: true,
    ingredients: true
  });
  const data = useMemo(() => stagePanelData(brew, records), [brew, records]);
  const state = data.primary;
  const confirmLogAll = useConfirmLogAll();
  const translate = (key: string, fallback: string) =>
    t(key, { defaultValue: fallback });

  const volume = (liters: number | null | undefined) =>
    typeof liters === "number" && Number.isFinite(liters) && liters > 0
      ? `${number(liters * L_TO_VOLUME[data.volumeUnit as VolumeUnit])} ${unit(data.volumeUnit)}`
      : "—";
  const amount = (
    addition: { amount: number | null; unit: string | null } | null
  ) =>
    addition && typeof addition.amount === "number"
      ? [number(addition.amount), addition.unit && unit(addition.unit)]
          .filter(Boolean)
          .join(" ")
      : null;

  const entry = { brewId: brew.id, name, stage };
  const openEntry = (params: Record<string, string>) =>
    router.push({ pathname: "/add-entry", params: { ...entry, ...params } });
  const openPlanned = (row: string, extra: Record<string, string> = {}) =>
    openEntry({ type: "ADDITION", planned: "1", row, ...extra });

  async function enqueue(inputs: (EnqueueEntryInput | null)[]) {
    const ready = inputs.filter(
      (input): input is EnqueueEntryInput => input !== null
    );
    if (!outbox || !ready.length) return;
    setSaving(true);
    try {
      await outbox.enqueueAll(ready);
    } finally {
      setSaving(false);
    }
  }

  const blockReason = state.nutrientBlock
    ? t(
        {
          needOg: "brews.primary.nutrientsNeedOg",
          needYeast: "brews.primary.nutrientsNeedYeast",
          needGoFerm: "brews.primary.nutrientsNeedGoFermDecision"
        }[state.nutrientBlock]
      )
    : null;
  const disabled = !outbox || saving;

  function statusLabel(status: LoggedStatus) {
    return status === "queued"
      ? t("mobileBrews.plannedAdditions.queued")
      : t("brews.primary.logged");
  }

  /** A collapsible section; one whose recipe list is empty (count 0) is left out. */
  function section(
    id: string,
    title: string,
    children: ReactNode,
    count?: number
  ) {
    if (count === 0) return null;
    const expanded = open[id] ?? false;
    return (
      <View style={styles.section}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          onPress={() =>
            setOpen((current) => ({ ...current, [id]: !expanded }))
          }
          style={({ pressed }) => [
            styles.sectionHeader,
            pressed && styles.pressed
          ]}
        >
          <Text style={styles.heading}>{title}</Text>
          <DisclosureIcon open={expanded} />
        </Pressable>
        {expanded ? <View style={styles.sectionBody}>{children}</View> : null}
      </View>
    );
  }

  // Only the next step is offered here; the others wait in the sections below.
  const next =
    state.pitchPending && !state.hasNutrientBasis
      ? {
          label: t("brews.actions.logOg"),
          onPress: () =>
            openEntry({
              type: "GRAVITY",
              role: "OG",
              unit: brew.gravity_unit_preference
            })
        }
      : state.pitchPending && !state.hasLoggedYeast
        ? {
            label: t("brews.actions.logYeast"),
            onPress: () => openPlanned("yeast")
          }
        : state.pitchPending && state.hasPlannedGoFerm && !state.hasLoggedGoFerm
          ? {
              label: t("brews.actions.logGoFerm"),
              onPress: () => openPlanned("go-ferm")
            }
          : state.nutrientsPending && state.nextNutrient && !blockReason
            ? {
                label: t("brews.primary.logNextNutrient"),
                onPress: () =>
                  openPlanned(`nutrient:${state.nextNutrient!.index}`)
              }
            : state.fgPending
              ? {
                  label: t("brews.actions.logFg"),
                  onPress: () =>
                    openEntry({
                      type: "GRAVITY",
                      role: "FG",
                      unit: brew.gravity_unit_preference
                    })
                }
              : state.transferPending
                ? {
                    label: t("brews.actions.logSecondaryVolume"),
                    onPress: () => openEntry({ type: "VOLUME" })
                  }
                : null;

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
          value={
            state.hasLoggedOg
              ? gravity(state.loggedOg)
              : state.suggestedOg && state.suggestedOg > 1
                ? t("brews.primary.suggestedOgAvailable")
                : "—"
          }
          warn={!state.hasLoggedOg || state.ogDiffersFromSuggestion}
        />
        <Tile
          label={t("brews.primary.fg")}
          value={gravity(state.finalGravity)}
          warn={!state.hasLoggedFg || state.fgOutsideEstimate}
        />
        <Tile
          label={t("brews.primary.currentVolume")}
          value={volume(brew.current_volume_liters)}
          warn={!state.hasCurrentVolume}
        />
        <Tile
          label={t("brews.primary.yeast")}
          value={state.yeast.logged?.name ?? "—"}
          warn={!state.hasLoggedYeast}
        />
      </View>

      {state.plannedTransfer ? (
        <View style={styles.notice}>
          <Text style={styles.label}>
            {`${t("brews.primary.plannedTransferVolume")}: ${volume(state.plannedTransfer.liters)} · ${number(state.plannedTransfer.lossPercentage)}%`}
          </Text>
          <Text style={styles.muted}>{t("brews.primary.lossDisclaimer")}</Text>
          {state.hasCurrentVolume ? (
            <Text style={styles.muted}>
              {t("brews.primary.measuredVolumeUsed")}
            </Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.notice}>
        <Text accessibilityRole="header" style={styles.label}>
          {t(focusKey)}
        </Text>
        <Text style={styles.muted}>{t("brews.primary.workflowHint")}</Text>
        {outbox ? (
          <View style={styles.actions}>
            {next ? (
              <Button
                grow="full"
                primary
                label={next.label}
                onPress={next.onPress}
              />
            ) : null}
            <Button
              grow={next ? true : "full"}
              primary={!next}
              label={t("brews.moveToSecondary")}
              onPress={() =>
                router.push({
                  pathname: "/change-stage",
                  params: { brewId: brew.id, name }
                })
              }
            />
            {state.hasLoggedOg ? (
              <Button
                grow
                label={t("brews.actions.logReading")}
                onPress={() =>
                  openEntry({
                    type: "GRAVITY",
                    unit: brew.gravity_unit_preference
                  })
                }
              />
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
              title={
                state.yeast.name
                  ? itemLabel(state.yeast.name)
                  : t("brews.primary.yeast")
              }
              amount={
                state.yeast.amount
                  ? `${number(state.yeast.amount.value)} ${unit(state.yeast.amount.unit)}`
                  : null
              }
              status={data.status(state.yeast.logged?.entryId)}
              statusLabel={statusLabel}
              actionLabel={t("brews.primary.log")}
              disabled={!outbox}
              onLog={() => openPlanned("yeast")}
            />
          ) : null}
          {state.goFerm ? (
            <WorkRow
              title={
                state.goFerm.logged?.name
                  ? itemLabel(state.goFerm.logged.name)
                  : t("brews.primary.goFerm")
              }
              detail={
                state.goFerm.logged && !state.goFerm.used
                  ? t("brews.primary.goFermNotUsed")
                  : `${number(state.goFerm.loggedWaterMl ?? state.goFerm.waterMl, 0)} mL ${t("water")}`
              }
              amount={
                state.goFerm.logged && !state.goFerm.used
                  ? "0 g"
                  : (amount(state.goFerm.logged) ??
                    `${number(state.goFerm.amount)} g`)
              }
              status={data.status(state.goFerm.logged?.entryId)}
              statusLabel={statusLabel}
              actionLabel={t("brews.primary.log")}
              disabled={!outbox}
              onLog={() => openPlanned("go-ferm")}
            />
          ) : null}
          {state.goFerm && !state.hasLoggedGoFerm && outbox ? (
            <Button
              label={t("mobileBrews.stagePanel.markGoFermNotUsed")}
              disabled={disabled}
              onPress={() =>
                void enqueue([
                  goFermNotUsedInput(brew, records, translate, new Date())
                ])
              }
            />
          ) : null}
          {!state.hasLoggedYeast && outbox ? (
            <Button
              label={t(
                state.yeast.planned
                  ? "brews.primary.logDifferentYeast"
                  : "brews.actions.logYeast"
              )}
              onPress={() =>
                openPlanned(
                  "yeast",
                  state.yeast.planned ? { manualYeast: "1" } : {}
                )
              }
            />
          ) : null}
        </>
      )}

      {section(
        "ingredients",
        `${t("brews.primary.ingredients")} · ${state.ingredientsDone}/${state.ingredients.length}`,
        <>
          {outbox && state.missingIngredients.length > 0 ? (
            <Button
              label={t("mobileBrews.stagePanel.logAllMissing", {
                count: state.missingIngredients.length
              })}
              disabled={disabled}
              onPress={() =>
                confirmLogAll(
                  missingIngredientInputs(brew, records, translate, new Date()),
                  (inputs) => void enqueue(inputs)
                )
              }
            />
          ) : null}
          {state.ingredients.length ? (
            state.ingredients.map((item) => (
              <WorkRow
                key={item.id}
                title={itemLabel(item.name)}
                detail={
                  item.secondary
                    ? `${t("brews.planned.altAmount")}: ${item.secondary}`
                    : null
                }
                amount={amount(item.logged) ?? item.primary}
                status={
                  item.isLogged ? data.status(item.logged?.entryId) : null
                }
                statusLabel={statusLabel}
                actionLabel={t("brews.primary.log")}
                disabled={!outbox}
                onLog={() => openPlanned(`ingredient:${item.id}`)}
              />
            ))
          ) : (
            <Text style={styles.muted}>
              {t("brews.primary.noPrimaryIngredients")}
            </Text>
          )}
        </>,
        state.ingredients.length
      )}

      {section(
        "additives",
        `${t("brews.primary.additives")} · ${state.additivesDone}/${state.additives.length}`,
        state.additives.length ? (
          state.additives.map((item) => (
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
          ))
        ) : (
          <Text style={styles.muted}>{t("brews.primary.noAdditives")}</Text>
        ),
        state.additives.length
      )}

      {section(
        "nutrients",
        `${t("brews.primary.nutrients")} · ${state.nutrientsDone}/${state.nutrients.length}`,
        state.nutrients.length ? (
          <>
            <Text style={styles.muted}>
              {t("brews.primary.nutrientsRecipeBuilderNotice")}
            </Text>
            {state.nutrientsUsingPlannedIngredients ? (
              <Text style={[styles.notice, styles.warn, styles.muted]}>
                {t("brews.primary.nutrientsUsingPlannedIngredients")}
              </Text>
            ) : null}
            {state.nutrientsRemainingAfterPlan ? (
              <Text style={[styles.notice, styles.warn, styles.muted]}>
                {t("brews.primary.nutrientsRemainingAfterPlan")}
              </Text>
            ) : null}
            {state.nutrients.map((row) => (
              <WorkRow
                key={row.index}
                title={t("brews.primary.nutrientAddition", {
                  index: row.index
                })}
                detail={row.components
                  .map(
                    (item) =>
                      `${itemLabel(item.name)}: ${number(item.amount)} ${unit(item.unit)}`
                  )
                  .join(", ")}
                amount={`${number(row.total)} g`}
                status={
                  row.isLogged
                    ? (data.status(row.logged?.entryId) ?? "logged")
                    : null
                }
                statusLabel={statusLabel}
                actionLabel={t("brews.primary.log")}
                disabled={!outbox || Boolean(blockReason)}
                disabledReason={blockReason}
                onLog={() => openPlanned(`nutrient:${row.index}`)}
              />
            ))}
          </>
        ) : (
          <Text style={styles.muted}>{t("brews.primary.noNutrients")}</Text>
        ),
        state.nutrients.length
      )}

      {section(
        "notes",
        `${t("brews.primary.recipeNotes")} · ${state.notesDone}/${state.notes.length}`,
        state.notes.length ? (
          state.notes.map((item) => (
            <WorkRow
              key={item.id}
              title={item.text}
              status={item.isLogged ? data.noteStatus(item.id) : null}
              statusLabel={statusLabel}
              actionLabel={t("brews.primary.addNote")}
              disabled={disabled}
              onLog={() =>
                Alert.alert(t("brews.primary.recipeNoteTitle"), item.text, [
                  {
                    text: t("mobileBrews.changeStage.cancel"),
                    style: "cancel"
                  },
                  {
                    text: t("brews.primary.addNote"),
                    onPress: () =>
                      void enqueue([recipeNoteInput(brew.id, item, new Date())])
                  }
                ])
              }
            />
          ))
        ) : (
          <Text style={styles.muted}>{t("brews.primary.noRecipeNotes")}</Text>
        ),
        state.notes.length
      )}
    </View>
  );
}

/** What the later panels share: the data, formatting and actions. */
function usePanelActions({ brew, stage, records, name }: Props) {
  const tools = usePanelTools();
  const { t, number, unit } = tools;
  const outbox = useBrewEntryOutbox();
  const [saving, setSaving] = useState(false);
  const data = useMemo(
    () => stagePanelData(brew, records, (ph) => ph.toFixed(2)),
    [brew, records]
  );
  const volumeIn = (
    liters: number | null | undefined,
    volumeUnit: string = data.volumeUnit,
    allowZero = false
  ) =>
    typeof liters === "number" &&
    Number.isFinite(liters) &&
    (allowZero ? liters >= 0 : liters > 0)
      ? `${number(liters * (L_TO_VOLUME[volumeUnit as VolumeUnit] ?? 1))} ${unit(volumeUnit)}`
      : "—";
  const entry = { brewId: brew.id, name, stage };
  const openEntry = (params: Record<string, string>) =>
    router.push({ pathname: "/add-entry", params: { ...entry, ...params } });
  return {
    ...tools,
    outbox,
    saving,
    disabled: !outbox || saving,
    data,
    translate: (key: string, fallback: string) =>
      t(key, { defaultValue: fallback }),
    volume: volumeIn,
    amount: (
      addition: { amount: number | null; unit: string | null } | null
    ) =>
      addition && typeof addition.amount === "number"
        ? [number(addition.amount), addition.unit && unit(addition.unit)]
            .filter(Boolean)
            .join(" ")
        : null,
    openEntry,
    openPlanned: (row: string, extra: Record<string, string> = {}) =>
      openEntry({ type: "ADDITION", planned: "1", row, ...extra }),
    openStageChange: () =>
      router.push({
        pathname: "/change-stage",
        params: { brewId: brew.id, name }
      }),
    openBottling: (entryId?: string) =>
      router.push({
        pathname: "/bottling",
        params: { brewId: brew.id, ...(entryId ? { entryId } : null) }
      }),
    async enqueue(inputs: (EnqueueEntryInput | null)[]) {
      const ready = inputs.filter(
        (input): input is EnqueueEntryInput => input !== null
      );
      if (!outbox || !ready.length) return;
      setSaving(true);
      try {
        await outbox.enqueueAll(ready);
      } finally {
        setSaving(false);
      }
    },
    statusLabel: (status: LoggedStatus) =>
      status === "queued"
        ? t("mobileBrews.plannedAdditions.queued")
        : t("brews.primary.logged")
  };
}

function Section({
  title,
  initiallyOpen = true,
  children
}: {
  title: string;
  initiallyOpen?: boolean;
  children: ReactNode;
}) {
  const { styles } = usePanelTools();
  const [expanded, setExpanded] = useState(initiallyOpen);
  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={({ pressed }) => [
          styles.sectionHeader,
          pressed && styles.pressed
        ]}
      >
        <Text style={styles.heading}>{title}</Text>
        <DisclosureIcon open={expanded} />
      </Pressable>
      {expanded ? <View style={styles.sectionBody}>{children}</View> : null}
    </View>
  );
}

function Notice({
  title,
  body,
  tone,
  children
}: {
  title?: string;
  body?: string;
  tone?: "warn" | "error";
  children?: ReactNode;
}) {
  const { styles } = usePanelTools();
  return (
    <View
      style={[
        styles.notice,
        tone === "warn" && styles.warn,
        tone === "error" && styles.error
      ]}
    >
      {title ? <Text style={styles.label}>{title}</Text> : null}
      {body ? <Text style={styles.muted}>{body}</Text> : null}
      {children}
    </View>
  );
}

function SecondaryPanel(props: Props) {
  const { brew, records } = props;
  const p = usePanelActions(props);
  const { styles, t, number, gravity, itemLabel, data } = p;
  const state = data.secondary;
  // The web's Scale buttons: once pressed, suggestions follow the current volume.
  const [scaleIngredients, setScaleIngredients] = useState(false);
  const [scaleAdditives, setScaleAdditives] = useState(false);
  const scaled = useMemo(
    () => scaledSuggestions(brew, records),
    [brew, records]
  );
  const ingredientSuggestion = (id: string) =>
    scaleIngredients ? scaled.ingredients.get(id) : undefined;
  const additiveSuggestion = (id: string) =>
    scaleAdditives ? scaled.additives.get(id) : undefined;
  const scaledFor = {
    ingredients: scaleIngredients ? scaled.ingredients : new Map(),
    additives: scaleAdditives ? scaled.additives : new Map()
  };
  const scaledParam = (on: boolean): Record<string, string> =>
    on ? { scaled: "1" } : {};

  /** Like the web, logging secondary ingredients before the recipe's stabilizers asks first. */
  function beforeStabilizers(action: () => void) {
    if (!state.stabilizersPending) return action();
    Alert.alert(
      t("brews.secondary.secondaryBeforeStabilizersTitle"),
      t("brews.secondary.secondaryBeforeStabilizersHelp"),
      [
        { text: t("mobileBrews.changeStage.cancel"), style: "cancel" },
        { text: t("continue"), onPress: action }
      ]
    );
  }
  const confirmLogAll = useConfirmLogAll();
  const logAll = (inputs: (EnqueueEntryInput | null)[]) =>
    confirmLogAll(inputs, (ready) => void p.enqueue(ready));
  const logMissingSecondary = () =>
    beforeStabilizers(() =>
      logAll(
        missingSecondaryInputs(
          brew,
          records,
          p.translate,
          new Date(),
          scaledFor
        )
      )
    );
  // Only the next step stands out; missing additions are logged from their list below.
  const next =
    state.stabilizersPending && state.stabilizerPlan
      ? ("stabilizers" as const)
      : !state.hasCurrentVolume
        ? ("volume" as const)
        : state.readyForBulkAge
          ? ("bulkAge" as const)
          : null;
  const sulfiteLabel = (
    supplemental: NonNullable<typeof state.supplemental>
  ) =>
    supplemental.sulfiteForm === "campden"
      ? t("campden")
      : t(supplemental.stabilizerType === "kmeta" ? "kMeta" : "naMeta");

  return (
    <View style={styles.card}>
      <View style={styles.tiles}>
        <Tile
          label={t("brews.secondary.currentVolume")}
          value={p.volume(
            brew.current_volume_liters,
            state.stabilizerPlan?.volumeUnit
          )}
          warn={!state.hasCurrentVolume}
        />
        <Tile
          label={t("brews.secondary.latestGravity")}
          value={gravity(brew.latest_gravity)}
          warn={false}
        />
        <Tile
          label={t("brews.secondary.additions")}
          value={`${state.ingredientsDone}/${state.ingredients.length}`}
          warn={state.missingIngredients.length > 0}
        />
        <Tile
          label={t("brewStage.BULK_AGE")}
          value={t(
            state.readyForBulkAge
              ? "brews.secondary.ready"
              : "brews.secondary.needsReview"
          )}
          warn={!state.readyForBulkAge}
        />
      </View>

      {state.plannedBottling ? (
        <Notice
          title={`${t("brews.secondary.plannedBottlingVolume")}: ${p.volume(state.plannedBottling.liters, state.plannedBottling.unit)}`}
          body={t("brews.secondary.bottlingLossDisclaimer")}
        />
      ) : null}

      <Notice
        title={t(
          state.readyForBulkAge
            ? "brews.secondary.focusReady"
            : "brews.secondary.focusTracking"
        )}
        body={t("brews.secondary.workflowHint")}
      >
        {p.outbox ? (
          <View style={styles.actions}>
            {next === "stabilizers" ? (
              <Button
                grow="full"
                primary
                label={t("brews.secondary.logStabilizers")}
                onPress={() => p.openEntry({ type: "ADDITION", planned: "1" })}
              />
            ) : null}
            {/* The notice below offers this when a volume is due after stabilizers. */}
            {state.needsVolumeReading && state.stabilizerPlan ? null : (
              <Button
                grow={next === "volume" ? "full" : true}
                primary={next === "volume"}
                label={t("brews.actions.logVolume")}
                onPress={() => p.openEntry({ type: "VOLUME" })}
              />
            )}
            <Button
              grow={next === "bulkAge" ? "full" : true}
              primary={next === "bulkAge"}
              label={t("brews.secondary.moveToBulkAge")}
              onPress={p.openStageChange}
            />
            <Button
              grow
              label={t("brews.secondary.bottlePackage")}
              onPress={p.openBottling}
            />
          </View>
        ) : null}
      </Notice>

      {state.needsVolumeReading && state.stabilizerPlan ? (
        <Notice
          tone="warn"
          title={t("brews.secondary.recordVolumeAfterStabilizersTitle")}
          body={t("brews.secondary.recordVolumeAfterStabilizersHelp")}
        >
          <View style={styles.infoRow}>
            <Text style={[styles.muted, styles.grow]}>
              {t("brews.secondary.estimatedVolumeAfterStabilizers")}
            </Text>
            <Text style={styles.infoValue}>
              {p.volume(
                state.stabilizerPlan.adjustedTotalVolumeL,
                state.stabilizerPlan.volumeUnit
              )}
            </Text>
          </View>
          {p.outbox ? (
            <Button
              label={t("brews.actions.logVolume")}
              onPress={() => p.openEntry({ type: "VOLUME" })}
            />
          ) : null}
        </Notice>
      ) : null}

      {state.supplemental ? (
        <Notice
          tone="error"
          title={t("brews.secondary.supplementalStabilizersTitle")}
          body={t("brews.secondary.supplementalStabilizersHelp")}
        >
          <View style={styles.infoRow}>
            <Text style={[styles.muted, styles.grow]}>{t("sorbate")}</Text>
            <Text
              style={styles.infoValue}
            >{`${number(state.supplemental.additional.sorbate, 3)} g ${t("brews.secondary.additionalNeeded")}`}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={[styles.muted, styles.grow]}>
              {sulfiteLabel(state.supplemental)}
            </Text>
            <Text style={styles.infoValue}>
              {state.supplemental.sulfiteForm === "campden"
                ? `${number(state.supplemental.additional.campden, 1)} ${t("tablets")} ${t("brews.secondary.additionalNeeded")}`
                : `${number(state.supplemental.additional.sulfite, 3)} g ${t("brews.secondary.additionalNeeded")}`}
            </Text>
          </View>
          {p.outbox ? (
            <Button
              label={t("brews.secondary.logSupplementalStabilizers")}
              disabled={p.disabled}
              onPress={() =>
                logAll(
                  supplementalStabilizerInputs(
                    brew,
                    records,
                    p.translate,
                    new Date()
                  )
                )
              }
            />
          ) : null}
        </Notice>
      ) : null}

      {/* Recipe sections with nothing in them are left out. */}
      {state.ingredients.length > 0 ? (
        <Section
          title={`${t("brews.secondary.ingredients")} · ${state.ingredientsDone}/${state.ingredients.length}`}
        >
          {p.outbox && state.missingIngredients.length > 0 ? (
            <Button
              label={t("mobileBrews.stagePanel.logAllMissing", {
                count: state.missingIngredients.length
              })}
              disabled={p.disabled}
              onPress={logMissingSecondary}
            />
          ) : null}
          {/* Scaling needs a recipe volume and a current volume; without them the button is hidden, not greyed out. */}
          {p.outbox && state.canScale && !scaleIngredients ? (
            <Button
              label={t("brews.secondary.scaleSecondaryIngredients")}
              onPress={() => setScaleIngredients(true)}
            />
          ) : null}
          {state.ingredients.length
            ? state.ingredients.map((item) => {
                const suggestion = ingredientSuggestion(item.id);
                const alternate = suggestion
                  ? item.line.amounts.basis === "volume"
                    ? `${number(suggestion.weightAmount)} ${suggestion.weightUnit}`
                    : `${number(suggestion.volumeAmount)} ${suggestion.volumeUnit}`
                  : item.secondary;
                return (
                  <WorkRow
                    key={item.id}
                    title={itemLabel(item.name)}
                    detail={
                      alternate
                        ? `${t("brews.planned.altAmount")}: ${alternate}`
                        : null
                    }
                    amount={
                      p.amount(item.logged) ??
                      (suggestion
                        ? `${number(suggestion.basisAmount)} ${suggestion.basisUnit}`
                        : item.primary)
                    }
                    status={
                      item.isLogged ? data.status(item.logged?.entryId) : null
                    }
                    statusLabel={p.statusLabel}
                    actionLabel={t("brews.primary.log")}
                    disabled={!p.outbox}
                    onLog={() =>
                      beforeStabilizers(() =>
                        p.openPlanned(
                          `ingredient:${item.id}`,
                          scaledParam(scaleIngredients)
                        )
                      )
                    }
                  />
                );
              })
            : null}
        </Section>
      ) : null}

      {state.additives.length > 0 ? (
        <Section
          title={`${t("brews.secondary.recipeAdditives")} · ${state.additivesDone}/${state.additives.length}`}
        >
          {p.outbox && state.missingAdditives.length > 0 ? (
            <Button
              label={t("mobileBrews.stagePanel.logAllMissing", {
                count: state.missingAdditives.length
              })}
              disabled={p.disabled}
              onPress={() =>
                logAll(
                  missingAdditiveInputs(
                    brew,
                    records,
                    p.translate,
                    new Date(),
                    scaledFor
                  )
                )
              }
            />
          ) : null}
          {p.outbox && state.canScale && !scaleAdditives ? (
            <Button
              label={t("brews.secondary.scaleAdditives")}
              onPress={() => setScaleAdditives(true)}
            />
          ) : null}
          {state.additives.length
            ? state.additives.map((item) => {
                const suggestion = additiveSuggestion(item.id);
                return (
                  <WorkRow
                    key={item.id}
                    title={itemLabel(item.name)}
                    amount={
                      p.amount(item.logged) ??
                      (suggestion
                        ? `${number(suggestion.amount)} ${suggestion.unit}`
                        : item.amount)
                    }
                    status={
                      item.isLogged ? data.status(item.logged?.entryId) : null
                    }
                    statusLabel={p.statusLabel}
                    actionLabel={t("brews.primary.log")}
                    disabled={!p.outbox}
                    onLog={() =>
                      p.openPlanned(
                        `additive:${item.id}`,
                        scaledParam(scaleAdditives)
                      )
                    }
                  />
                );
              })
            : null}
        </Section>
      ) : null}

      {state.notes.length > 0 ? (
        <Section
          title={`${t("brews.secondary.recipeNotes")} · ${state.notesDone}/${state.notes.length}`}
        >
          {state.notes.length
            ? state.notes.map((item) => (
                <WorkRow
                  key={item.id}
                  title={item.text}
                  status={item.isLogged ? data.noteStatus(item.id) : null}
                  statusLabel={p.statusLabel}
                  actionLabel={t("brews.primary.addNote")}
                  disabled={p.disabled}
                  onLog={() =>
                    Alert.alert(
                      t("brews.secondary.recipeNoteTitle"),
                      item.text,
                      [
                        {
                          text: t("mobileBrews.changeStage.cancel"),
                          style: "cancel"
                        },
                        {
                          text: t("brews.primary.addNote"),
                          onPress: () =>
                            void p.enqueue([
                              secondaryNoteInput(brew.id, item, new Date())
                            ])
                        }
                      ]
                    )
                  }
                />
              ))
            : null}
        </Section>
      ) : null}
    </View>
  );
}

function BulkAgePanel(props: Props) {
  const p = usePanelActions(props);
  const { styles, t, gravity, itemLabel, data } = p;
  const state = data.bulkAge;
  return (
    <View style={styles.card}>
      <View style={styles.tiles}>
        <Tile
          label={t("brews.bulkAge.currentVolume")}
          value={p.volume(props.brew.current_volume_liters)}
          warn={!state.hasCurrentVolume}
        />
        <Tile
          label={t("brews.bulkAge.latestGravity")}
          value={gravity(state.latestGravity)}
          warn={false}
        />
        <Tile
          label={t("brews.bulkAge.finalGravity")}
          value={gravity(state.finalGravity)}
          warn={!state.finalGravity}
        />
        <Tile
          label={t("brews.bulkAge.outstandingItems")}
          value={String(state.outstandingCount)}
          warn={state.outstandingCount > 0}
        />
      </View>
      <Notice
        title={t("brews.bulkAge.focus")}
        body={t("brews.bulkAge.workflowHint")}
      >
        {p.outbox ? (
          <View style={styles.actions}>
            <Button
              grow="full"
              primary
              label={t("brews.bulkAge.addNote")}
              onPress={() => p.openEntry({ type: "NOTE" })}
            />
            <Button
              grow
              label={t("brews.bulkAge.addTasting")}
              onPress={() => p.openEntry({ type: "TASTING" })}
            />
            <Button
              grow
              label={t("brews.actions.logGravity")}
              onPress={() =>
                p.openEntry({
                  type: "GRAVITY",
                  unit: props.brew.gravity_unit_preference
                })
              }
            />
            <Button
              grow
              label={t("brews.actions.logVolume")}
              onPress={() => p.openEntry({ type: "VOLUME" })}
            />
            {/* Opens the stage list, where the brew can also be completed. */}
            <Button
              grow
              label={t("brews.bulkAge.moveToPackaged")}
              onPress={p.openStageChange}
            />
          </View>
        ) : null}
      </Notice>
      {state.outstandingCount > 0 ? (
        <Section
          title={`${t("brews.bulkAge.outstandingRecipeItems")} · ${state.outstandingCount}`}
        >
          {state.outstandingCount > 0 ? (
            <>
              {state.missingSecondary.map((item) => (
                <WorkRow
                  key={`ingredient-${item.id}`}
                  title={itemLabel(item.name)}
                  detail={
                    item.secondary
                      ? `${t("brews.planned.altAmount")}: ${item.secondary}`
                      : null
                  }
                  amount={p.amount(item.logged) ?? item.primary}
                  status={null}
                  statusLabel={p.statusLabel}
                  actionLabel={t("brews.primary.log")}
                  disabled={!p.outbox}
                  onLog={() => p.openPlanned(`ingredient:${item.id}`)}
                />
              ))}
              {state.missingAdditives.map((item) => (
                <WorkRow
                  key={`additive-${item.id}`}
                  title={itemLabel(item.name)}
                  amount={p.amount(item.logged) ?? item.amount}
                  status={null}
                  statusLabel={p.statusLabel}
                  actionLabel={t("brews.primary.log")}
                  disabled={!p.outbox}
                  onLog={() => p.openPlanned(`additive:${item.id}`)}
                />
              ))}
            </>
          ) : null}
        </Section>
      ) : null}
    </View>
  );
}

/** A packaging session's bottle rows, as the web's packaging recap lists them. */
function BottleRows({
  rows,
  volume
}: {
  rows: { label: string; quantity: number; totalLiters: number }[];
  volume: (liters: number) => string;
}) {
  const { styles, number } = usePanelTools();
  return (
    <View style={styles.chips}>
      {rows.map((row, index) => (
        <View key={`${row.label}-${index}`} style={styles.chip}>
          <Text
            style={styles.rowTitle}
          >{`${number(row.quantity, 0)} ${row.label}`}</Text>
          {row.totalLiters > 0 ? (
            <Text style={styles.muted}>{volume(row.totalLiters)}</Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function PackagedPanel(props: Props) {
  const p = usePanelActions(props);
  const { styles, t, number, data } = p;
  const state = data.packaged;
  const { packaging } = state;
  const sessions = props.brew.entries.filter(
    (entry) => entry.type === "PACKAGING"
  ).length;
  return (
    <View style={styles.card}>
      <View style={styles.tiles}>
        <Tile
          label={t("brews.packaged.packagedVolume")}
          value={p.volume(state.displayVolumeL)}
          warn={!state.displayVolumeL}
        />
        <Tile
          label={t("brews.packaged.packageCount")}
          value={state.packageCount > 0 ? number(state.packageCount, 0) : "—"}
          warn={!state.packaging}
        />
        <Tile
          label={t("brews.packaged.completion")}
          value={t(
            state.readyToComplete
              ? "brews.packaged.ready"
              : "brews.packaged.needsPackaging"
          )}
          warn={!state.readyToComplete}
        />
      </View>
      {sessions > 1 ? (
        <Text style={styles.muted}>{t("mobileBrews.bottling.latestOnly")}</Text>
      ) : null}
      <Notice
        title={t("brews.packaged.focus")}
        body={t("brews.packaged.workflowHint")}
      >
        {p.outbox ? (
          <View style={styles.actions}>
            {state.readyToComplete ? (
              <Button
                grow="full"
                primary
                label={t("brews.bulkAge.markComplete")}
                onPress={p.openStageChange}
              />
            ) : null}
            {packaging ? (
              <>
                <Button
                  grow
                  label={t("mobileBrews.bottling.edit")}
                  onPress={() => p.openBottling(packaging.id)}
                />
                <Button
                  grow
                  label={t("mobileBrews.bottling.more")}
                  onPress={() => p.openBottling()}
                />
              </>
            ) : (
              <Button
                grow="full"
                primary
                label={t("mobileBrews.bottling.action")}
                onPress={() => p.openBottling()}
              />
            )}
            <Button
              grow
              label={t("brews.bulkAge.addNote")}
              onPress={() => p.openEntry({ type: "NOTE" })}
            />
            <Button
              grow
              label={t("brews.bulkAge.addTasting")}
              onPress={() => p.openEntry({ type: "TASTING" })}
            />
          </View>
        ) : null}
      </Notice>
      {state.packaging && state.packagingData?.bottleRows?.length ? (
        <Notice
          title={t(
            sessions > 1
              ? "brews.packaged.latestPackaging"
              : "brews.complete.packagingRecap"
          )}
        >
          <BottleRows
            rows={state.packagingData.bottleRows}
            volume={(liters) => p.volume(liters)}
          />
        </Notice>
      ) : null}
    </View>
  );
}

function CompletePanel(props: Props) {
  const p = usePanelActions(props);
  const { styles, t, number, gravity, data, i18n } = {
    ...p,
    i18n: useTranslation().i18n
  };
  const state = data.complete;
  const date = (value: string | null) => {
    const parsed = value ? new Date(value) : null;
    return parsed && Number.isFinite(parsed.getTime())
      ? new Intl.DateTimeFormat(i18n.language, {
          year: "numeric",
          month: "short",
          day: "numeric"
        }).format(parsed)
      : "—";
  };
  const abv =
    state.abv != null && state.abv >= 0 ? `${number(state.abv)}%` : "—";
  return (
    <View style={styles.card}>
      <View style={styles.tiles}>
        <Tile
          label={t("brews.complete.completed")}
          value={date(state.completedAt)}
          warn={false}
        />
        <Tile
          label={t("brews.complete.abv")}
          value={abv}
          warn={state.abv == null}
        />
        <Tile
          label={t("brews.complete.packagedVolume")}
          value={p.volume(state.packagedVolumeL)}
          warn={!state.packagedVolumeL}
        />
        <Tile
          label={t("brews.packaged.packageCount")}
          value={state.packageCount > 0 ? number(state.packageCount, 0) : "—"}
          warn={state.packageCount <= 0}
        />
        <Tile
          label={t("brews.complete.originalGravity")}
          value={gravity(state.originalGravity)}
          warn={!state.originalGravity}
        />
        <Tile
          label={t("brews.complete.finalGravity")}
          value={gravity(state.finalGravity)}
          warn={!state.finalGravity}
        />
        <Tile
          label={t("iSpindelDashboard.brews.latestGrav")}
          value={gravity(state.latestGravity)}
          warn={!state.latestGravity}
        />
      </View>
      <Notice title={t("brews.complete.packagingRecap")}>
        <Text style={styles.muted}>
          {`${p.volume(state.packagingData?.packagedVolumeLiters)}${state.packageCount > 0 ? ` · ${number(state.packageCount, 0)} ${t("brews.packaged.packages")}` : ""}`}
        </Text>
        {state.packagingData?.bottleRows?.length ? (
          <BottleRows
            rows={state.packagingData.bottleRows}
            volume={(liters) => p.volume(liters)}
          />
        ) : null}
        {state.packaging?.note ? (
          <Text style={styles.body}>{state.packaging.note}</Text>
        ) : null}
        {!state.packaging ? (
          <Text style={styles.muted}>{t("brews.complete.noPackaging")}</Text>
        ) : null}
      </Notice>
      <Section
        title={t(
          state.hasTastings
            ? "brews.complete.recentTastings"
            : "brews.complete.recentNotes"
        )}
      >
        {state.finalNotes.length ? (
          state.finalNotes.map((entry) => (
            <View key={entry.id} style={styles.row}>
              <View style={styles.grow}>
                <Text style={styles.rowTitle}>
                  {entry.title ||
                    t(entry.type === "TASTING" ? "tasting" : "note")}
                </Text>
                <Text style={styles.muted}>
                  {date(entry.datetime ?? entry.createdAt ?? null)}
                </Text>
                {entry.note ? (
                  <Text style={styles.body}>{entry.note}</Text>
                ) : null}
              </View>
            </View>
          ))
        ) : (
          <Text style={styles.muted}>{t("brews.complete.noFinalNotes")}</Text>
        )}
      </Section>
      {p.outbox ? (
        <Button
          label={t("brews.bulkAge.addTasting")}
          onPress={() => p.openEntry({ type: "TASTING" })}
        />
      ) : null}
    </View>
  );
}

function Tile({
  label,
  value,
  warn
}: {
  label: string;
  value: string;
  warn: boolean;
}) {
  const { styles } = usePanelTools();
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={[styles.tileValue, warn && styles.warnText]}>{value}</Text>
    </View>
  );
}

function ItemRow({
  title,
  detail,
  amount
}: {
  title: string;
  detail?: string | null;
  amount: string;
}) {
  const { i18n } = useTranslation();
  const { styles } = usePanelTools();
  return (
    <View style={styles.row}>
      <View style={styles.grow}>
        <Text style={styles.rowTitle}>{title}</Text>
        {detail ? (
          <Text style={styles.muted}>{roundAmountText(detail, i18n.language)}</Text>
        ) : null}
      </View>
      <Text style={styles.rowAmount}>{roundAmountText(amount, i18n.language)}</Text>
    </View>
  );
}

function InfoBlock({
  title,
  rows
}: {
  title: string;
  rows: [string, string][];
}) {
  const { styles } = usePanelTools();
  return (
    <View style={styles.notice}>
      <Text accessibilityRole="header" style={styles.label}>
        {title}
      </Text>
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
  const { i18n } = useTranslation();
  const { styles } = usePanelTools();
  return (
    <View style={[styles.row, status && styles.rowDone]}>
      <View style={styles.grow}>
        <Text style={styles.rowTitle}>{title}</Text>
        {detail ? (
          <Text style={styles.muted}>{roundAmountText(detail, i18n.language)}</Text>
        ) : null}
        {!status && disabled && disabledReason ? (
          <Text style={styles.muted}>{disabledReason}</Text>
        ) : null}
      </View>
      <View style={styles.rowEnd}>
        {amount ? (
          <Text style={styles.rowAmount}>{roundAmountText(amount, i18n.language)}</Text>
        ) : null}
        {status ? (
          <Text style={styles.muted}>{statusLabel(status)}</Text>
        ) : (
          <Button
            accessibilityLabel={`${actionLabel}, ${title}`}
            disabled={disabled}
            label={actionLabel}
            onPress={onLog}
            small
          />
        )}
      </View>
    </View>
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
    heading: {
      color: colors.text,
      flex: 1,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    label: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    body: { color: colors.text, fontSize: typography.size.body },
    muted: { color: colors.textMuted, fontSize: typography.size.caption },
    notice: {
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      gap: spacing.xs,
      padding: spacing.md
    },
    warn: { borderColor: colors.warning },
    error: { borderColor: colors.error },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    chip: {
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    warnText: { color: colors.warning },
    tiles: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    tile: {
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      flexGrow: 1,
      gap: spacing.xs,
      padding: spacing.md,
      width: "45%"
    },
    tileLabel: {
      color: colors.textMuted,
      fontSize: typography.size.caption,
      textTransform: "uppercase"
    },
    tileValue: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
      marginTop: spacing.sm
    },
    section: {
      borderColor: colors.border,
      borderTopWidth: 1,
      gap: spacing.sm,
      paddingTop: spacing.sm
    },
    sectionHeader: {
      alignItems: "center",
      flexDirection: "row",
      gap: spacing.md,
      minHeight: 44
    },
    sectionBody: { gap: spacing.sm },
    // Rows inside the panel's card, divided by lines rather than each in a box.
    row: {
      alignItems: "center",
      borderColor: colors.border,
      borderTopWidth: StyleSheet.hairlineWidth,
      flexDirection: "row",
      gap: spacing.md,
      minHeight: 44,
      paddingTop: spacing.sm
    },
    rowDone: { opacity: 0.7 },
    rowTitle: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    rowAmount: { color: colors.textMuted, fontSize: typography.size.caption },
    rowEnd: {
      alignItems: "center",
      flexDirection: "row",
      flexShrink: 1,
      flexWrap: "wrap",
      gap: spacing.md,
      justifyContent: "flex-end"
    },
    grow: { flex: 1 },
    infoRow: { flexDirection: "row", gap: spacing.md },
    infoValue: {
      color: colors.text,
      flexShrink: 1,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold,
      textAlign: "right"
    },
    pressed: { opacity: 0.6 }
  });
}
