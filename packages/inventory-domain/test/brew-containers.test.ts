import assert from "node:assert/strict";
import test from "node:test";

import {
  activeContainerGroups,
  addContainerGroup,
  addableContainerGroups,
  brewContainerIds,
  buildContainerChange,
  containerSummary,
  containersChanged,
  removeContainerGroup,
  setUnlabeledCount,
  toggleContainerUnit,
  unlabeledCount,
  vesselGroups
} from "../src/brew-containers";

const unit = (id: string, group: string, extra: { label?: string; brew?: string; type?: string } = {}) => ({
  id,
  group_id: group,
  name: group === "carboy" ? "Carboy" : group === "bucket" ? "Bucket" : "Hydrometer",
  type: extra.type ?? "vessel",
  label: extra.label ?? null,
  brew: extra.brew ? { id: extra.brew } : null
});

// Carboys: c1 on this brew, c2 on another brew, c3 free, c4 labeled and free.
const equipment = [
  unit("c1", "carboy", { brew: "mine" }),
  unit("c2", "carboy", { brew: "other" }),
  unit("c3", "carboy"),
  unit("c4", "carboy", { label: "Blue" }),
  unit("b1", "bucket", { brew: "other" }),
  unit("h1", "hydrometer", { type: "tool" })
];
const groups = vesselGroups(equipment);
const carboy = groups.find((group) => group.id === "carboy")!;
const bucket = groups.find((group) => group.id === "bucket")!;

test("only vessels are container groups, and current units come from the brew", () => {
  assert.deepEqual(groups.map((group) => group.id), ["carboy", "bucket"]);
  assert.deepEqual(brewContainerIds(equipment, "mine"), ["c1"]);
});

test("shown and addable groups follow the selection and what this brew may use", () => {
  const active = activeContainerGroups(groups, ["c1"], []);
  assert.deepEqual(active.map((group) => group.id), ["carboy"]);
  // Every bucket is on another brew, so none can be added.
  assert.deepEqual(addableContainerGroups(groups, active, "mine").map((group) => group.id), []);
  assert.deepEqual(addableContainerGroups(groups, [], "mine").map((group) => group.id), ["carboy"]);
  assert.deepEqual(activeContainerGroups(groups, [], ["bucket"]).map((group) => group.id), ["bucket"]);
});

test("adding prefers a free unlabeled unit; removing clears the whole group", () => {
  assert.deepEqual(addContainerGroup([], carboy, "mine"), ["c3"]);
  assert.deepEqual(addContainerGroup(["x"], bucket, "mine"), ["x"]);
  assert.deepEqual(removeContainerGroup(["c1", "c3", "c4", "b9"], carboy), ["b9"]);
});

test("unlabeled counts keep chosen units first and refuse impossible counts", () => {
  assert.deepEqual(unlabeledCount(["c1"], carboy, "mine"), { max: 2, count: 1 });
  assert.deepEqual(setUnlabeledCount(["c1", "c4"], carboy, "mine", 2), ["c4", "c1", "c3"]);
  assert.deepEqual(setUnlabeledCount(["c1", "c3"], carboy, "mine", 1), ["c1"]);
  assert.deepEqual(setUnlabeledCount(["c1"], carboy, "mine", 0), []);
  assert.equal(setUnlabeledCount(["c1"], carboy, "mine", 3), null);
  assert.equal(setUnlabeledCount(["c1"], carboy, "mine", -1), null);
  assert.equal(setUnlabeledCount(["c1"], carboy, "mine", 1.5), null);
});

test("labeled units toggle on their own", () => {
  assert.deepEqual(toggleContainerUnit(["c1"], "c4", true), ["c1", "c4"]);
  assert.deepEqual(toggleContainerUnit(["c1", "c4"], "c4", false), ["c1"]);
});

test("the summary lists selected types with counts", () => {
  assert.deepEqual(
    containerSummary(groups, ["c1", "c4"]).map(({ name, count }) => ({ name, count })),
    [{ name: "Carboy", count: 2 }]
  );
  assert.deepEqual(containerSummary(groups, []), []);
});

test("a change is sent only for a different selection, with the starting units as expected", () => {
  assert.equal(containersChanged(["a", "b"], ["b", "a"]), false);
  assert.equal(containersChanged(["a"], ["a", "b"]), true);
  const base = { canManage: true, current: ["c1"], operationId: "op" };
  assert.equal(buildContainerChange({ ...base, draft: null }), undefined);
  assert.equal(buildContainerChange({ ...base, draft: { expected: ["c1"], ids: ["c1"] } }), undefined);
  assert.equal(buildContainerChange({ ...base, canManage: false, draft: { expected: ["c1"], ids: [] } }), undefined);
  assert.deepEqual(buildContainerChange({ ...base, draft: { expected: ["c1"], ids: ["c1", "c3"] } }), {
    operation_id: "op",
    expected_ids: ["c1"],
    equipment_ids: ["c1", "c3"]
  });
});
