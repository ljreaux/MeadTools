/** The list with the item at `index` moved one place up (-1) or down (1). */
export function moveItem<T>(items: readonly T[], index: number, offset: -1 | 1): T[] {
  const next = [...items];
  const [moved] = next.splice(index, 1);
  next.splice(index + offset, 0, moved!);
  return next;
}
