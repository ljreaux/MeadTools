import { useTranslation } from "react-i18next";

import { BuilderButton, BuilderRow } from "./builder-ui";

/**
 * Up, Down and Remove for one line of a list, in place of the web's drag
 * handles and trash button.
 */
export function LineActions({
  name,
  index,
  count,
  onMove,
  onRemove
}: {
  /** Names the line for screen readers, such as "Honey" or "Note 2". */
  name: string;
  index: number;
  count: number;
  onMove: (offset: -1 | 1) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  return (
    <BuilderRow>
      <BuilderButton
        accessibilityLabel={t("mobileRecipes.builder.moveUpNamed", { name })}
        disabled={index === 0}
        grow
        label={t("mobileRecipes.builder.moveUp")}
        onPress={() => onMove(-1)}
      />
      <BuilderButton
        accessibilityLabel={t("mobileRecipes.builder.moveDownNamed", { name })}
        disabled={index === count - 1}
        grow
        label={t("mobileRecipes.builder.moveDown")}
        onPress={() => onMove(1)}
      />
      <BuilderButton
        accessibilityLabel={t("mobileRecipes.builder.removeNamed", { name })}
        destructive
        grow
        label={t("mobileRecipes.builder.remove")}
        onPress={onRemove}
      />
    </BuilderRow>
  );
}
