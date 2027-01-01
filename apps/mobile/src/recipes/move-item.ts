/** The list with the item at `index` moved one place up (-1) or down (1). */
export function moveItem<T>(items: readonly T[], index: number, offset: -1 | 1): T[] {
  const next = [...items];
  const [moved] = next.splice(index, 1);
  next.splice(index + offset, 0, moved!);
  return next;
}

/**
 * The index of the nearest item before (-1) or after (1) `index` in the same
 * group, or null at the group's end. Lines shown under group labels (primary
 * and secondary ingredients) move within their group.
 */
export function neighbourInGroup<T>(
  items: readonly T[],
  index: number,
  offset: -1 | 1,
  sameGroup: (a: T, b: T) => boolean
): number | null {
  const item = items[index];
  if (item === undefined) return null;
  for (let other = index + offset; other >= 0 && other < items.length; other += offset) {
    if (sameGroup(items[other]!, item)) return other;
  }
  return null;
}

/** The list with the items at `a` and `b` swapped. */
export function swapItems<T>(items: readonly T[], a: number, b: number): T[] {
  const next = [...items];
  [next[a], next[b]] = [next[b]!, next[a]!];
  return next;
}
