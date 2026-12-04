import assert from "node:assert/strict";
import test from "node:test";

import {
  STAGE_FLOW,
  activeStageWarnings,
  stageChecklist,
  stageMoveDecision,
  stageWarnings,
  trackerStage,
  type StageContext
} from "../src/stage-flow";

const none: StageContext = {
  hasRecipeLinked: false,
  hasOriginalGravity: false,
  hasFinalGravity: false,
  hasYeastAddition: false,
  hasCurrentVolume: false,
  hasPackagingEntry: false,
  hasPackagedVolume: false,
  missingPrimaryIngredients: false,
  missingSecondaryIngredients: false,
  missingAdditives: false,
  missingPlannedNutrients: false,
  finalGravityOutsideEstimate: false,
  needsSecondaryFollowupReadings: false
};
const all: StageContext = {
  ...none,
  hasRecipeLinked: true,
  hasOriginalGravity: true,
  hasFinalGravity: true,
  hasYeastAddition: true,
  hasCurrentVolume: true,
  hasPackagingEntry: true,
  hasPackagedVolume: true
};
const readyForSecondary: StageContext = {
  ...none,
  hasOriginalGravity: true,
  hasFinalGravity: true,
  hasCurrentVolume: true,
  hasYeastAddition: true
};

test("stabilized and backsweetened brews are tracked as bulk aging", () => {
  assert.equal(trackerStage("STABILIZED"), "BULK_AGE");
  assert.equal(trackerStage("BACKSWEETENED"), "BULK_AGE");
  assert.equal(trackerStage("PRIMARY"), "PRIMARY");
  assert.deepEqual(STAGE_FLOW, ["PLANNED", "PRIMARY", "SECONDARY", "BULK_AGE", "PACKAGED", "COMPLETE"]);
});

test("the current stage is a no-op", () => {
  assert.deepEqual(stageMoveDecision("PRIMARY", "PRIMARY", all), {
    allowed: false, isNoOp: true, direction: "none", unmet: []
  });
  assert.equal(stageMoveDecision("BULK_AGE", "STABILIZED", all).isNoOp, true);
});

test("moving backward is always allowed", () => {
  assert.deepEqual(stageMoveDecision("PRIMARY", "BULK_AGE", none), {
    allowed: true, isNoOp: false, direction: "backward", unmet: []
  });
});

test("primary needs a linked recipe", () => {
  assert.deepEqual(stageMoveDecision("PRIMARY", "PLANNED", none).unmet, ["linkRecipe"]);
  assert.equal(stageMoveDecision("PRIMARY", "PLANNED", { ...none, hasRecipeLinked: true }).allowed, true);
});

test("leaving primary needs OG, FG, current volume and yeast, like the web tracker", () => {
  const leavingPrimary = ["originalGravity", "finalGravity", "currentVolume", "yeast"];
  assert.deepEqual(stageMoveDecision("SECONDARY", "PRIMARY", none).unmet, leavingPrimary);
  assert.equal(stageMoveDecision("SECONDARY", "PRIMARY", readyForSecondary).allowed, true);
  assert.deepEqual(
    stageMoveDecision("SECONDARY", "PRIMARY", { ...readyForSecondary, hasYeastAddition: false }).unmet,
    ["yeast"]
  );
  // Jumping past secondary uses secondary's prerequisites, not the destination's.
  assert.deepEqual(stageMoveDecision("COMPLETE", "PRIMARY", none).unmet, leavingPrimary);
  assert.equal(stageMoveDecision("COMPLETE", "PRIMARY", readyForSecondary).allowed, true);
  assert.deepEqual(stageMoveDecision("COMPLETE", "PLANNED", none).unmet, leavingPrimary);
});

test("the checklist hides final gravity until an OG is logged", () => {
  assert.deepEqual(stageChecklist("SECONDARY", "PRIMARY", none), [
    { prerequisite: "originalGravity", met: false },
    { prerequisite: "currentVolume", met: false },
    { prerequisite: "yeast", met: false }
  ]);
  assert.deepEqual(stageChecklist("SECONDARY", "PRIMARY", { ...none, hasOriginalGravity: true, hasCurrentVolume: true }), [
    { prerequisite: "originalGravity", met: true },
    { prerequisite: "finalGravity", met: false },
    { prerequisite: "currentVolume", met: true },
    { prerequisite: "yeast", met: false }
  ]);
  assert.deepEqual(stageChecklist("PRIMARY", "SECONDARY", none), []);
  assert.deepEqual(stageChecklist("SECONDARY", "SECONDARY", none), []);
});

test("completing from secondary or later needs packaging and a packaged volume", () => {
  assert.deepEqual(stageMoveDecision("COMPLETE", "PACKAGED", none).unmet, ["packagingRecorded", "packagedVolume"]);
  assert.deepEqual(
    stageMoveDecision("COMPLETE", "BULK_AGE", { ...none, hasPackagingEntry: true }).unmet,
    ["packagedVolume"]
  );
  assert.equal(stageMoveDecision("PACKAGED", "BULK_AGE", none).allowed, true);
  assert.equal(stageMoveDecision("BULK_AGE", "SECONDARY", none).allowed, true);
});

test("each stage lists the web tracker's warnings in order", () => {
  assert.deepEqual(stageWarnings("PLANNED"), []);
  assert.deepEqual(stageWarnings("PRIMARY"), [
    "missingPrimaryIngredients",
    "missingOriginalGravity",
    "missingFinalGravity",
    "missingYeast",
    "missingNutrients",
    "finalGravityEstimateMismatch"
  ]);
  assert.deepEqual(stageWarnings("SECONDARY"), [
    "missingPrimaryIngredients",
    "missingSecondaryIngredients",
    "missingAdditives",
    "missingCurrentVolume",
    "secondaryFollowupReadingsMissing"
  ]);
  assert.deepEqual(stageWarnings("BULK_AGE"), ["missingFinalGravity", "missingCurrentVolume", "outstandingRecipeItems"]);
  assert.deepEqual(stageWarnings("PACKAGED"), ["missingPackagingEntry", "missingPackagedVolume"]);
  assert.deepEqual(stageWarnings("COMPLETE"), []);
});

test("only active warnings are shown, and stabilized brews use bulk aging's", () => {
  assert.deepEqual(activeStageWarnings("PRIMARY", all), []);
  assert.deepEqual(activeStageWarnings("PRIMARY", { ...all, hasFinalGravity: false, missingPlannedNutrients: true }), [
    "missingFinalGravity",
    "missingNutrients"
  ]);
  assert.deepEqual(activeStageWarnings("STABILIZED", { ...all, missingAdditives: true }), ["outstandingRecipeItems"]);
  assert.deepEqual(activeStageWarnings("BACKSWEETENED", { ...all, missingSecondaryIngredients: true }), [
    "outstandingRecipeItems"
  ]);
  assert.deepEqual(activeStageWarnings("PACKAGED", none), ["missingPackagingEntry", "missingPackagedVolume"]);
  assert.deepEqual(activeStageWarnings("COMPLETE", none), []);
});
