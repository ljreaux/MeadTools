import { useMemo } from "react";
import { Linking } from "react-native";
import { useTranslation } from "react-i18next";

import type { AdditiveCatalogItem, AdditiveLine, NoteLine, Notes } from "@meadtools/recipe-builder";

import { useCatalog } from "@/catalogs/use-catalog";
import {
  CalculatorField,
  CalculatorLink,
  CalculatorNote,
  CalculatorSwitch,
  Chips,
  DecimalInput,
  ResultCard
} from "@/components/calculator-ui";
import { MetabisulfiteField } from "@/components/stabilizer-fields";
import { formatCalculatorResult } from "@/tools/calculator-input";

import { BuilderButton, BuilderCard, BuilderHeading, BuilderInput, BuilderText } from "./builder-ui";
import { CatalogNameField } from "./catalog-name-field";
import { LineActions } from "./line-actions";
import { moveItem } from "./move-item";
import { useRecipeBuilder } from "./recipe-builder-provider";

type NoteGroup = keyof Notes;

/** The wiki page the web builder's stabilizer tooltip links to. */
const STABILIZATION_WIKI_URL = "https://wiki.meadtools.com/en/process/stabilization";

/** The web builder's limit on additive and note lines. */
const MAX_LINES = 15;

/** The web's additive units, weight then volume then count, with its labels. */
const ADDITIVE_UNITS = ["g", "mg", "kg", "oz", "lbs", "ml", "liters", "fl_oz", "quarts", "gal", "tsp", "tbsp", "units"] as const;
const ADDITIVE_UNIT_LABELS: Record<(typeof ADDITIVE_UNITS)[number], string> = {
  g: "G",
  mg: "MG",
  kg: "KG",
  oz: "OZ",
  lbs: "LBS",
  ml: "ML",
  liters: "LIT",
  fl_oz: "FLOZ",
  quarts: "QUARTS",
  gal: "GALS",
  tsp: "TSP",
  tbsp: "TBSP",
  units: "UNITS"
};

export function StabilizersSection() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const { state, view, dispatch } = useRecipeBuilder();
  const { adding, takingPh, phReading, type } = state.stabilizers;
  const { sorbate, sulfite, campden } = view.stabilizerResults;
  const grams = (value: number) => `${formatCalculatorResult(locale, value, 3)} ${t("units.g")}`;

  return (
    <>
      <BuilderHeading>{t("stabilizersHeading")}</BuilderHeading>
      <CalculatorNote>{t("tipText.stabilizers")}</CalculatorNote>
      <CalculatorLink label={t("tipText.linkText")} onPress={() => void Linking.openURL(STABILIZATION_WIKI_URL)} />
      <CalculatorSwitch
        label={t("adding")}
        onValueChange={(next) => dispatch({ type: "stabilizers/setAdding", adding: next })}
        value={adding}
      />
      {adding ? (
        <>
          <CalculatorSwitch
            label={t("pH")}
            onValueChange={(next) => dispatch({ type: "stabilizers/setTakingPh", takingPh: next })}
            value={takingPh}
          />
          {takingPh ? (
            <CalculatorField label={t("mobileRecipes.builder.phReading")}>
              <DecimalInput
                label={t("mobileRecipes.builder.phReading")}
                onChangeText={(text) => dispatch({ type: "stabilizers/setPhReading", phReading: text })}
                value={phReading}
              />
            </CalculatorField>
          ) : null}
          {sorbate > 0 ? (
            <>
              <ResultCard title={t("results")} values={[{ label: t("kSorbate"), value: grams(sorbate) }]} />
              <BuilderText kind="muted">{t("AND")}</BuilderText>
              <MetabisulfiteField
                onChange={(next) => dispatch({ type: "stabilizers/setType", stabilizerType: next === "kMeta" ? "kmeta" : "nameta" })}
                value={type === "kmeta" ? "kMeta" : "naMeta"}
              />
              <ResultCard
                note={t("tipText.campden")}
                values={[
                  { label: t(type === "kmeta" ? "kMeta" : "naMeta"), value: grams(sulfite) },
                  // Rounded to a tenth of a tablet, as on the web.
                  { label: `${t("accountPage.or")} ${t("campden")}`, value: formatCalculatorResult(locale, Math.round(campden * 10) / 10, 1) }
                ]}
              />
            </>
          ) : (
            <BuilderText kind="muted">{t("noSorb")}</BuilderText>
          )}
        </>
      ) : null}
    </>
  );
}

export function AdditivesSection() {
  const { t } = useTranslation();
  const { state, dispatch } = useRecipeBuilder();
  const catalog = useCatalog("additives");
  const additives = useMemo<AdditiveCatalogItem[]>(
    () =>
      (catalog.data?.data ?? []).map((item) => ({
        id: item.id,
        name: item.name,
        dosage: String(item.dosage),
        unit: item.unit
      })),
    [catalog.data]
  );

  return (
    <>
      <BuilderHeading>{t("additivesHeading")}</BuilderHeading>
      {catalog.isError ? <BuilderText kind="muted">{t("mobileRecipes.builder.additiveCatalogUnavailable")}</BuilderText> : null}
      {state.additives.length === 0 ? <BuilderText kind="muted">{t("additives.empty")}</BuilderText> : null}
      {state.additives.map((line, index) => (
        <AdditiveCard catalog={additives} count={state.additives.length} index={index} key={line.lineId} line={line} />
      ))}
      <BuilderButton
        disabled={state.additives.length >= MAX_LINES}
        label={t("additives.addNew")}
        onPress={() => dispatch({ type: "additive/add" })}
      />
    </>
  );
}

function AdditiveCard({
  line,
  index,
  count,
  catalog
}: {
  line: AdditiveLine;
  index: number;
  count: number;
  catalog: readonly AdditiveCatalogItem[];
}) {
  const { t } = useTranslation();
  const { state, dispatch } = useRecipeBuilder();
  const { lineId } = line;
  const title = line.name.trim() || t("mobileRecipes.builder.unnamedAdditive");
  const setName = (name: string) =>
    // A name that is exactly a catalog additive fills in its dosage, as on the web.
    dispatch({ type: "additive/setName", lineId, name, catalogItem: catalog.find((item) => item.name === name) });

  return (
    <BuilderCard>
      <CatalogNameField
        catalog={catalog}
        customHint={t("mobileRecipes.builder.customAdditive")}
        label={t("name")}
        name={line.name}
        onChangeName={setName}
        onSelect={(item) => setName(item.name)}
        placeholder={t("mobileRecipes.builder.ingredientSearch")}
      />
      <CalculatorField label={t("PDF.addAmount")}>
        <DecimalInput
          label={`${title}, ${t("PDF.addAmount")}, ${t(ADDITIVE_UNIT_LABELS[line.unit as keyof typeof ADDITIVE_UNIT_LABELS] ?? line.unit)}`}
          onChangeText={(amount) => dispatch({ type: "additive/setAmount", lineId, amount })}
          value={line.amount}
        />
        <Chips
          compact
          label={t("mobileRecipes.builder.additiveUnit")}
          onChange={(unit) => dispatch({ type: "additive/setUnit", lineId, unit })}
          optionLabel={(unit) => t(ADDITIVE_UNIT_LABELS[unit])}
          options={ADDITIVE_UNITS}
          value={(ADDITIVE_UNITS as readonly string[]).includes(line.unit) ? (line.unit as (typeof ADDITIVE_UNITS)[number]) : null}
        />
      </CalculatorField>
      <LineActions
        count={count}
        index={index}
        name={title}
        onMove={(offset) => dispatch({ type: "additive/reorder", additives: moveItem(state.additives, index, offset) })}
        onRemove={() => dispatch({ type: "additive/remove", lineId })}
      />
    </BuilderCard>
  );
}

const NOTE_GROUPS = [
  { group: "primary", title: "notes.subtitleOne" },
  { group: "secondary", title: "notes.subtitleTwo" }
] as const satisfies readonly { group: NoteGroup; title: string }[];

export function NotesSection() {
  const { t } = useTranslation();
  const { state, dispatch } = useRecipeBuilder();

  return (
    <>
      <BuilderHeading>{t("notes.title")}</BuilderHeading>
      {NOTE_GROUPS.map(({ group, title }) => {
        const notes = state.notes[group];
        return (
          <BuilderCard key={group}>
            <BuilderHeading>{t(title)}</BuilderHeading>
            {notes.length === 0 ? <BuilderText kind="muted">{t("emptyNotes")}</BuilderText> : null}
            {notes.map((note, index) => (
              <NoteCard count={notes.length} group={group} groupTitle={t(title)} index={index} key={note.lineId} note={note} />
            ))}
            <BuilderButton
              accessibilityLabel={`${t("newNote")}, ${t(title)}`}
              disabled={notes.length >= MAX_LINES}
              label={t("newNote")}
              onPress={() => dispatch({ type: "note/add", group })}
            />
          </BuilderCard>
        );
      })}
    </>
  );
}

function NoteCard({
  note,
  group,
  groupTitle,
  index,
  count
}: {
  note: NoteLine;
  group: NoteGroup;
  groupTitle: string;
  index: number;
  count: number;
}) {
  const { t } = useTranslation();
  const { state, dispatch } = useRecipeBuilder();
  const { lineId } = note;
  const name = `${groupTitle}, ${t("mobileRecipes.builder.noteNumber", { number: index + 1 })}`;

  return (
    <>
      <CalculatorField label={t("notes.note")}>
        <BuilderInput
          accessibilityLabel={`${name}, ${t("notes.note")}`}
          multiline
          onChangeText={(text) => dispatch({ type: "note/setText", group, lineId, text })}
          placeholder={t("notes.placeholder")}
          value={note.content[0]}
        />
      </CalculatorField>
      <CalculatorField label={t("notes.details")}>
        <BuilderInput
          accessibilityLabel={`${name}, ${t("notes.details")}`}
          multiline
          onChangeText={(details) => dispatch({ type: "note/setDetails", group, lineId, details })}
          placeholder={t("notes.placeholder")}
          value={note.content[1]}
        />
      </CalculatorField>
      <LineActions
        count={count}
        index={index}
        name={name}
        onMove={(offset) => dispatch({ type: "note/reorder", group, notes: moveItem(state.notes[group], index, offset) })}
        onRemove={() => dispatch({ type: "note/remove", group, lineId })}
      />
    </>
  );
}
