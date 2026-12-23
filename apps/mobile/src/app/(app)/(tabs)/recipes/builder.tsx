import { router, Stack, useNavigation } from "expo-router";
import { usePreventRemove } from "expo-router/react-navigation";
import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View
} from "react-native";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/button";
import { useCatalog } from "@/catalogs/use-catalog";
import { CalculatorScreen } from "@/components/calculator-ui";
import { Pressable } from "@/components/pressable";
import { useThemeColors } from "@/hooks/useThemeColors";
import {
  InitialDetailsSection,
  ResultsSection
} from "@/recipes/builder-sections";
import {
  AdditivesSection,
  NotesSection,
  StabilizersSection
} from "@/recipes/builder-extras";
import {
  NutrientResultsSection,
  NutrientsSection,
  useNutrientAutoSync
} from "@/recipes/builder-nutrients";
import {
  ResultsBar,
  StepFooter,
  StepTabs,
  type BuilderStep
} from "@/recipes/builder-steps";
import {
  BuilderGroupLabel,
  BuilderIconButton,
  BuilderInfo,
  BuilderLink,
  BuilderText,
  PINNED_TEXT_MAX_SCALE
} from "@/recipes/builder-ui";
import { DraftChoice } from "@/recipes/draft-choice";
import { DraftRecipeCard } from "@/recipes/draft-recipe-card";
import { EditRecipeCard } from "@/recipes/edit-recipe-card";
import { IngredientCard } from "@/recipes/ingredient-card";
import { useRecipeBuilder } from "@/recipes/recipe-builder-provider";
import { recipeSaveFailureKey } from "@/recipes/recipe-save-failure";
import {
  useRecipeSave,
  type RecipeSaveProblem
} from "@/recipes/use-recipe-save";
import { useContentWidth } from "@/layout/use-content-width";
import { splitListPaneWidth, windowClassFor } from "@/layout/window-class";

/** The web builder's limit on ingredient lines. */
const MAX_INGREDIENTS = 15;

export default function RecipeBuilderScreen() {
  const widthStyle = useContentWidth();
  // Expanded windows (the builder always has the whole window) put the
  // results in a column of their own.
  const { width: windowWidth } = useWindowDimensions();
  const twoColumn = windowClassFor(windowWidth) === "expanded";
  const { t } = useTranslation();
  const { colors } = useThemeColors();
  const navigation = useNavigation();
  const {
    state,
    dispatch,
    ready,
    draftChoice,
    target,
    stopEditing,
    isEditingNow,
    currentSession
  } = useRecipeBuilder();
  const recipeSave = useRecipeSave();
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const catalog = useCatalog("ingredients");
  const ingredients = catalog.data?.data ?? [];
  const editing = target.kind === "edit";
  const { saving } = recipeSave;
  const justSaved = editing && savedAt !== null && !state.isDirty;
  const [step, setStep] = useState<BuilderStep>("ingredients");
  const changeStep = (next: BuilderStep) => {
    // A focused field on the step being left would unmount, and Android
    // then focuses another field, which beside the steps is a results field.
    if (twoColumn) TextInput.State.currentlyFocusedInput()?.blur();
    setStep(next);
  };
  const scrollRef = useRef<ScrollView>(null);
  // One ingredient's fields are open at a time; a newly added one opens.
  const [openLine, setOpenLine] = useState<string | null>(null);
  const [knownLines, setKnownLines] = useState(
    () => new Set(state.ingredients.map((line) => line.lineId))
  );
  const addedLine = state.ingredients.find(
    (line) => !knownLines.has(line.lineId)
  );
  if (addedLine) {
    setKnownLines(new Set(state.ingredients.map((line) => line.lineId)));
    // Lines replaced all at once (a reset or a target batch) stay closed.
    setOpenLine(
      state.ingredients.length === knownLines.size + 1 ? addedLine.lineId : null
    );
  }
  useNutrientAutoSync();

  // A new step starts at its top. Scrolling after it renders, since the
  // previous step's offset would otherwise carry over to a long step.
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step]);

  // Closing the builder leaves the saved recipe for the new-recipe draft.
  // Changes not saved or discarded (the app closed the screen) stay on the
  // device for the next visit. Only the recipe or draft this screen opened
  // with closes, not one a link opened over it.
  useEffect(() => {
    const session = currentSession();
    return () => stopEditing({ keepChanges: true, session });
  }, [currentSession, stopEditing]);

  const problemMessage = (problem: RecipeSaveProblem) =>
    t(
      problem === "nameRequired"
        ? "nameRequired"
        : recipeSaveFailureKey(problem)
    );

  /** Saves the edited recipe; a problem also shows as an alert, since the card may be scrolled away. */
  const saveChanges = async () => {
    const problem = await recipeSave.saveChanges();
    if (problem) Alert.alert(t("errorLabel"), problemMessage(problem));
    else {
      setSavedAt(Date.now());
      // The edit card's confirmation is only on the Ingredients step.
      AccessibilityInfo.announceForAccessibility(t("recipeUpdate"));
    }
    return problem === null;
  };

  // Leaving a saved recipe with unsaved changes asks first, like the web's
  // unsaved-changes banner.
  usePreventRemove(editing && state.isDirty, ({ data }) => {
    // Already left by a save as a new recipe.
    if (!isEditingNow()) {
      navigation.dispatch(data.action);
      return;
    }
    Alert.alert(t("changesBanner.title"), t("mobileRecipes.save.leaveBody"), [
      { text: t("mobileRecipes.save.keepEditing"), style: "cancel" },
      {
        text: t("mobileRecipes.save.discard"),
        style: "destructive",
        onPress: () => {
          stopEditing();
          navigation.dispatch(data.action);
        }
      },
      {
        text: t("changesForm.submit"),
        onPress: () =>
          void saveChanges().then((saved) => {
            if (saved) navigation.dispatch(data.action);
          })
      }
    ]);
  });

  const save = () => {
    if (editing) void saveChanges();
    else
      router.push(
        target.kind === "draft"
          ? { pathname: "/recipes/save", params: { draft: "1" } }
          : "/recipes/save"
      );
  };
  const saveLabel = saving
    ? t("saving")
    : justSaved
      ? t("mobileRecipes.builder.saved")
      : t("save");

  const stepContent = (
    <>
      {step === "ingredients" ? (
        <>
          {editing ? (
            <EditRecipeCard
              justSaved={justSaved}
              onSave={() => void saveChanges()}
              recipeSave={recipeSave}
            />
          ) : null}
          {target.kind === "draft" ? <DraftRecipeCard /> : null}
          <InitialDetailsSection />
          <BuilderInfo>
            <BuilderText kind="muted">
              {t("mobileRecipes.builder.ingredientHint")}
            </BuilderText>
          </BuilderInfo>
          {catalog.isError ? (
            <BuilderText kind="muted">
              {t("mobileRecipes.builder.catalogUnavailable")}
            </BuilderText>
          ) : null}
          {state.ingredients.length === 0 ? (
            <BuilderText kind="muted">
              {t("mobileRecipes.builder.emptyIngredients")}
            </BuilderText>
          ) : null}
          {([false, true] as const).map((secondary) => {
            const lines = state.ingredients
              .map((line, index) => ({ line, index }))
              .filter(({ line }) => line.secondary === secondary);
            if (lines.length === 0) return null;
            return (
              <View key={String(secondary)}>
                <BuilderGroupLabel>
                  {t(secondary ? "PDF.secondary" : "PDF.primary")}
                </BuilderGroupLabel>
                <View style={{ marginTop: 16 }}>
                  {lines.map(({ line, index }) => (
                    <IngredientCard
                      catalog={ingredients}
                      expanded={openLine === line.lineId}
                      index={index}
                      key={line.lineId}
                      line={line}
                      onToggle={() =>
                        setOpenLine((current) =>
                          current === line.lineId ? null : line.lineId
                        )
                      }
                      unitDefaults={state.unitDefaults}
                    />
                  ))}
                </View>
              </View>
            );
          })}
          <Button
            disabled={state.ingredients.length >= MAX_INGREDIENTS}
            label={t("recipeBuilder.addNew")}
            onPress={() => dispatch({ type: "ingredient/add" })}
          />
          <BuilderLink
            detail={t("mobileRecipes.builder.settingsSummary")}
            onPress={() => router.push("/recipes/builder-settings")}
            title={t("mobileRecipes.builder.settings")}
          />
          {twoColumn ? null : <ResultsSection />}
        </>
      ) : step === "nutrients" ? (
        <NutrientsSection showResults={!twoColumn} />
      ) : step === "stabilizers" ? (
        <StabilizersSection />
      ) : step === "additives" ? (
        <AdditivesSection />
      ) : (
        <NotesSection />
      )}
      <StepFooter
        onChange={changeStep}
        onSave={save}
        saveLabel={saveLabel}
        saving={!ready || saving}
        value={step}
      />
    </>
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: t(
            editing
              ? "mobileRecipes.editRecipe"
              : target.kind === "draft"
                ? target.details.copyOf
                  ? "mobileCommunity.copy.title"
                  : "draftHandoff.title"
                : "recipeBuilder.homeHeading"
          ),
          headerRight: () => (
            <View style={{ alignItems: "center", flexDirection: "row" }}>
              <BuilderIconButton
                disabled={!ready}
                icon={{ ios: "slider.horizontal.3", android: "tune" }}
                label={t("mobileRecipes.builder.settings")}
                onPress={() => router.push("/recipes/builder-settings")}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !ready || saving }}
                disabled={!ready || saving}
                hitSlop={8}
                onPress={save}
                style={{
                  minHeight: 44,
                  justifyContent: "center",
                  paddingHorizontal: 8,
                  opacity: !ready || saving ? 0.5 : 1
                }}
              >
                <Text
                  maxFontSizeMultiplier={PINNED_TEXT_MAX_SCALE}
                  style={{ color: colors.text, fontSize: 17 }}
                >
                  {saveLabel}
                </Text>
              </Pressable>
            </View>
          )
        }}
      />
      {ready ? (
        twoColumn ? (
          // Inputs on the left, results on the right, each scrolling on its own
          // so the results stay in view while the inputs scroll.
          <View
            style={[
              builderStyles.columns,
              { backgroundColor: colors.background }
            ]}
          >
            <View style={builderStyles.inputs}>
              <View style={widthStyle}>
                <StepTabs onChange={changeStep} value={step} />
              </View>
              <CalculatorScreen scrollRef={scrollRef}>
                {stepContent}
              </CalculatorScreen>
            </View>
            {/* About a phone's width, like a list beside its item. */}
            <View
              style={[
                builderStyles.results,
                {
                  borderLeftColor: colors.border,
                  width: splitListPaneWidth(windowWidth)
                }
              ]}
            >
              <View style={widthStyle}>
                <ResultsBar />
              </View>
              <CalculatorScreen>
                <ResultsSection />
                <NutrientResultsSection />
              </CalculatorScreen>
            </View>
          </View>
        ) : (
          <View style={{ flex: 1, backgroundColor: colors.background }}>
            <View style={widthStyle}>
              <ResultsBar />
              <StepTabs onChange={changeStep} value={step} />
            </View>
            <CalculatorScreen scrollRef={scrollRef}>
              {stepContent}
            </CalculatorScreen>
          </View>
        )
      ) : draftChoice ? (
        <DraftChoice />
      ) : (
        <ActivityIndicator
          accessibilityLabel={t("mobileRecipes.builder.loading")}
          style={{ flex: 1 }}
        />
      )}
    </>
  );
}

const builderStyles = StyleSheet.create({
  columns: { flex: 1, flexDirection: "row" },
  inputs: { flex: 1 },
  results: { borderLeftWidth: StyleSheet.hairlineWidth }
});
