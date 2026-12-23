import { randomUUID } from "expo-crypto";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import type {
  EquipmentBrewSummary,
  EquipmentItem,
  UpdateEquipmentRequestBody
} from "@meadtools/api-contract";

import { Form } from "@/components/form";
import { TextField } from "@/components/text-field";
import { CollectionSave } from "./collection-ui";
import { buildEquipmentAssignment } from "./equipment-draft";
import { useFormGuard } from "@/hooks/use-form-guard";
import { StockChoiceRow, StockLinkGroup, StockText } from "./stock-ui";

export function brewLabel(brew: EquipmentBrewSummary, fallback: string) {
  return brew.name || brew.recipe_name || fallback;
}

export function EquipmentAssignment({
  item,
  name,
  brews,
  busy,
  retryOnly,
  error,
  onSave,
  onCancel
}: {
  item: EquipmentItem;
  name: string;
  brews: EquipmentBrewSummary[];
  busy: boolean;
  retryOnly: boolean;
  error: string | null;
  onSave: (input: UpdateEquipmentRequestBody | null) => void;
  onCancel: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [review] = useState(item);
  const [selected, setSelected] = useState(review.brew?.id ?? null);
  const [search, setSearch] = useState("");
  const [invalid, setInvalid] = useState(false);
  const disabled = busy || retryOnly;
  const cancel = useFormGuard({ values: selected, busy, onClose: onCancel });
  const untitled = t("equipment.untitledBrew");
  const filter = search.trim().toLocaleLowerCase(i18n.language);
  const choices = brews.filter((brew) =>
    brewLabel(brew, untitled).toLocaleLowerCase(i18n.language).includes(filter)
  );
  const reassigning =
    review.brew && selected !== null && review.brew.id !== selected;
  const releasing = review.brew && selected === null;

  function submit() {
    if (retryOnly) {
      onSave(null);
      return;
    }
    const input = buildEquipmentAssignment(review, selected, randomUUID());
    setInvalid(!input);
    if (input) onSave(input);
  }

  const options = [
    ...(review.brew ? [{ id: null, label: t("equipment.unassigned") }] : []),
    ...choices.map((brew) => ({
      id: brew.id,
      label: brewLabel(brew, untitled)
    }))
  ];

  return (
    <Form>
      <StockText kind="heading">
        {t("equipment.assignmentTitle", { name })}
      </StockText>
      {review.brew ? (
        <StockText>
          {t("mobileInventory.equipmentCurrentBrew", {
            name: brewLabel(review.brew, untitled)
          })}
        </StockText>
      ) : null}
      {brews.length ? (
        <TextField
          accessibilityLabel={t("mobileInventory.searchBrews")}
          placeholder={t("mobileInventory.searchBrews")}
          value={search}
          onChangeText={setSearch}
          editable={!disabled}
          autoCorrect={false}
        />
      ) : (
        <StockText kind="muted">
          {t("mobileInventory.noOngoingBrews")}
        </StockText>
      )}
      {options.length ? (
        <StockLinkGroup>
          {options.map(({ id, label }, index) => (
            <StockChoiceRow
              key={id ?? "unassigned"}
              first={index === 0}
              label={label}
              checked={selected === id}
              disabled={disabled}
              onPress={() => {
                setSelected(id);
                setInvalid(false);
              }}
            />
          ))}
        </StockLinkGroup>
      ) : null}
      {filter && !choices.length ? (
        <StockText kind="muted">
          {t("mobileInventory.noMatchingBrews")}
        </StockText>
      ) : null}
      {reassigning ? (
        <StockText>
          {t("equipment.reassignmentNotice", {
            name: brewLabel(review.brew!, untitled)
          })}
        </StockText>
      ) : null}
      <CollectionSave
        busy={busy}
        retryOnly={retryOnly}
        error={invalid ? t("mobileInventory.chooseDifferentBrew") : error}
        label={
          reassigning
            ? "equipment.reassign"
            : releasing
              ? "mobileInventory.releaseVessel"
              : "equipment.saveAssignment"
        }
        onSave={submit}
        onCancel={cancel}
      />
    </Form>
  );
}

export function EquipmentLabelEditor({
  item,
  busy,
  retryOnly,
  error,
  onSave,
  onCancel
}: {
  item: EquipmentItem;
  busy: boolean;
  retryOnly: boolean;
  error: string | null;
  onSave: (input: UpdateEquipmentRequestBody | null) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const [label, setLabel] = useState(item.label ?? "");
  const cancel = useFormGuard({ values: label, busy, onClose: onCancel });
  return (
    <Form>
      <StockText kind="heading">{t("mobileInventory.editUnitLabel")}</StockText>
      <TextField
        accessibilityLabel={t("mobileInventory.editUnitLabel")}
        placeholder={t("equipment.labelPlaceholder")}
        value={label}
        onChangeText={setLabel}
        maxLength={100}
        editable={!busy && !retryOnly}
      />
      <CollectionSave
        busy={busy}
        retryOnly={retryOnly}
        error={error}
        label="save"
        onSave={() =>
          onSave(
            retryOnly
              ? null
              : {
                  action: "label",
                  operation_id: randomUUID(),
                  label: label.trim() || null
                }
          )
        }
        onCancel={cancel}
      />
    </Form>
  );
}
