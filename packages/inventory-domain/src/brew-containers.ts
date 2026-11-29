import { groupEquipment } from "./equipment-groups";

/**
 * A brew's container choice (web BrewContainerFields, Mobile containers):
 * which vessel units the brew uses. Selections are lists of unit IDs; every
 * function returns a new list and never changes its input.
 */
export type ContainerUnit = {
  id: string;
  group_id: string;
  type: string;
  label: string | null;
  brew: { id: string } | null;
};

export type ContainerGroup<T extends ContainerUnit> = ReturnType<typeof groupEquipment<T>>[number];

/** The units on this brew now. */
export function brewContainerIds(equipment: readonly ContainerUnit[], brewId: string) {
  return equipment.filter((unit) => unit.brew?.id === brewId).map((unit) => unit.id);
}

/** Vessel groups; other equipment never holds a brew. */
export function vesselGroups<T extends ContainerUnit>(equipment: readonly T[]) {
  return groupEquipment(equipment.filter((unit) => unit.type === "vessel"));
}

/** Units this brew may use: free ones and its own. */
export function eligibleUnits<T extends ContainerUnit>(group: ContainerGroup<T>, brewId: string) {
  return group.units.filter((unit) => !unit.brew || unit.brew.id === brewId);
}

/** Groups shown for editing: those with selected units, plus groups just added or touched. */
export function activeContainerGroups<T extends ContainerUnit>(
  groups: readonly ContainerGroup<T>[],
  selected: readonly string[],
  includedGroupIds: readonly string[]
) {
  return groups.filter(
    (group) => group.units.some((unit) => selected.includes(unit.id)) || includedGroupIds.includes(group.id)
  );
}

/** Groups that can still be added: not shown yet, with a unit this brew may use. */
export function addableContainerGroups<T extends ContainerUnit>(
  groups: readonly ContainerGroup<T>[],
  active: readonly ContainerGroup<T>[],
  brewId: string
) {
  return groups.filter(
    (group) => !active.some((value) => value.id === group.id) && eligibleUnits(group, brewId).length > 0
  );
}

/** Adds one unit of a group: a free unlabeled one first, otherwise any unit this brew may use. */
export function addContainerGroup<T extends ContainerUnit>(
  selected: readonly string[],
  group: ContainerGroup<T>,
  brewId: string
) {
  const unit =
    group.units.find((value) => !value.brew && !value.label) ??
    group.units.find((value) => !value.brew || value.brew.id === brewId);
  return unit ? [...selected, unit.id] : [...selected];
}

/** Removes every unit of a group. */
export function removeContainerGroup<T extends ContainerUnit>(selected: readonly string[], group: ContainerGroup<T>) {
  return selected.filter((id) => !group.units.some((unit) => unit.id === id));
}

/** How many of a group's unlabeled units this brew may use, and how many are selected. */
export function unlabeledCount<T extends ContainerUnit>(
  selected: readonly string[],
  group: ContainerGroup<T>,
  brewId: string
) {
  const unlabeled = eligibleUnits(group, brewId).filter((unit) => !unit.label);
  return { max: unlabeled.length, count: unlabeled.filter((unit) => selected.includes(unit.id)).length };
}

/**
 * Sets how many unlabeled units of a group are selected, keeping units
 * already chosen first. Returns null for a count outside 0 to the maximum.
 */
export function setUnlabeledCount<T extends ContainerUnit>(
  selected: readonly string[],
  group: ContainerGroup<T>,
  brewId: string,
  next: number
) {
  const unlabeled = eligibleUnits(group, brewId).filter((unit) => !unit.label);
  if (!Number.isInteger(next) || next < 0 || next > unlabeled.length) return null;
  return [
    ...selected.filter((id) => !unlabeled.some((unit) => unit.id === id)),
    ...unlabeled
      .filter((unit) => selected.includes(unit.id))
      .concat(unlabeled.filter((unit) => !selected.includes(unit.id)))
      .slice(0, next)
      .map((unit) => unit.id)
  ];
}

/** Selects or clears one labeled unit. */
export function toggleContainerUnit(selected: readonly string[], unitId: string, checked: boolean) {
  return checked ? [...selected, unitId] : selected.filter((id) => id !== unitId);
}

/** Selected container types and counts, for the summary line. */
export function containerSummary<T extends ContainerUnit & { name: string }>(
  groups: readonly ContainerGroup<T>[],
  selected: readonly string[]
) {
  return groups
    .map((group) => ({
      group,
      name: group.item.name,
      count: group.units.filter((unit) => selected.includes(unit.id)).length
    }))
    .filter((entry) => entry.count > 0);
}

/** Whether a selection differs from the brew's current units, ignoring order. */
export function containersChanged(current: readonly string[], selected: readonly string[]) {
  return JSON.stringify([...current].sort()) !== JSON.stringify([...selected].sort());
}

/**
 * The brew metadata `containers` change for a draft, or undefined when there
 * is nothing to send. `expected` is the brew's units when editing started,
 * so the server can refuse a change made against a stale view.
 */
export function buildContainerChange(input: {
  canManage: boolean;
  current: readonly string[];
  draft: { expected: readonly string[]; ids: readonly string[] } | null;
  operationId: string;
}) {
  if (!input.canManage || input.draft === null || !containersChanged(input.current, input.draft.ids)) return undefined;
  return {
    operation_id: input.operationId,
    expected_ids: [...input.draft.expected],
    equipment_ids: [...input.draft.ids]
  };
}
