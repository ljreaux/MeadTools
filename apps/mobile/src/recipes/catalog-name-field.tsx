import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/button";
import { TextField } from "@/components/text-field";
import { CalculatorField } from "@/components/calculator-ui";
import { catalogLabelKey } from "@/tools/calculator-input";

import { BuilderText } from "./builder-ui";

/** How many catalog matches show under the name while typing. */
const MAX_MATCHES = 6;

/**
 * A name with catalog matches under it, like the web's searchable input:
 * picking a match calls `onSelect`; any other name is kept as typed.
 */
export function CatalogNameField<
  T extends { id: string | number; name: string }
>({
  label,
  name,
  catalog,
  placeholder,
  customHint,
  onChangeName,
  onSelect,
  hint,
  warning,
  editable = true,
  maxLength
}: {
  label: string;
  name: string;
  catalog: readonly T[];
  placeholder: string;
  /** Shown when the typed name matches nothing in the catalog. */
  customHint: string;
  onChangeName: (name: string) => void;
  onSelect: (item: T) => void;
  /** Help under the field while nothing is being searched. */
  hint?: string;
  /** What is wrong with the name, such as a missing one. */
  warning?: string | null;
  editable?: boolean;
  maxLength?: number;
}) {
  const { t, i18n } = useTranslation();
  const [searching, setSearching] = useState(false);
  const itemLabel = (item: T) =>
    t(catalogLabelKey(item.name), { defaultValue: item.name });
  const query = name.trim().toLocaleLowerCase(i18n.language);
  const matches =
    searching && query
      ? catalog
          .filter((item) => {
            const shown = itemLabel(item).toLocaleLowerCase(i18n.language);
            return (
              shown.includes(query) ||
              item.name.toLocaleLowerCase(i18n.language).includes(query)
            );
          })
          .slice(0, MAX_MATCHES)
      : [];

  return (
    <CalculatorField
      label={label}
      hint={searching && query ? undefined : hint}
      warning={warning}
    >
      <TextField
        accessibilityLabel={label}
        autoCorrect={false}
        editable={editable}
        invalid={Boolean(warning)}
        maxLength={maxLength}
        onBlur={() => setSearching(false)}
        onChangeText={(text) => {
          setSearching(true);
          onChangeName(text);
        }}
        placeholder={placeholder}
        value={name}
      />
      {matches.map((item) => (
        <Button
          key={item.id}
          label={itemLabel(item)}
          onPress={() => {
            setSearching(false);
            onSelect(item);
          }}
        />
      ))}
      {searching && query && matches.length === 0 && catalog.length > 0 ? (
        <BuilderText kind="muted">{customHint}</BuilderText>
      ) : null}
    </CalculatorField>
  );
}
