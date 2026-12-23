import { brewEntryData } from "./entry-data";
import { BREW_STAGES, type BrewStage } from "./projection";

type StagedEntry = { type: string; data?: unknown };

export function isBrewStage(value: unknown): value is BrewStage {
  return BREW_STAGES.includes(value as BrewStage);
}

/**
 * Groups entries (oldest first) by the stage the brew was in when each was
 * logged. The first stage change says where the history starts; a brew with
 * none has been in its current stage throughout. A stage change belongs to the
 * stage it leaves.
 */
export function groupEntriesByStage<T extends StagedEntry>(
  currentStage: BrewStage,
  entries: readonly T[]
): Array<{ stage: BrewStage; entries: T[] }> {
  const changes = entries.filter((entry) => entry.type === "STAGE_CHANGE");
  let stage = changes.map((entry) => brewEntryData(entry).from).find(isBrewStage) ?? currentStage;

  const groups = new Map<BrewStage, T[]>();
  for (const entry of entries) {
    groups.set(stage, [...(groups.get(stage) ?? []), entry]);
    if (entry.type !== "STAGE_CHANGE") continue;
    const { to } = brewEntryData(entry);
    if (isBrewStage(to)) stage = to;
  }

  return BREW_STAGES.flatMap((id) => {
    const grouped = groups.get(id);
    return grouped ? [{ stage: id, entries: grouped }] : [];
  });
}
