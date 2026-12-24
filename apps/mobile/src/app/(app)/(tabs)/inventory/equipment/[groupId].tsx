import { randomUUID } from "expo-crypto";
import {
  Stack,
  useFocusEffect,
  useLocalSearchParams,
  useRouter
} from "expo-router";
import { useCallback, useState } from "react";
import { Alert, View } from "react-native";
import { useTranslation } from "react-i18next";

import type {
  CreateEquipmentRequestBody,
  EquipmentItem,
  UpdateEquipmentRequestBody
} from "@meadtools/api-contract";
import { groupEquipment } from "@meadtools/inventory-domain";

import { Button } from "@/components/button";
import { CalculatorScreen } from "@/components/calculator-ui";
import {
  CollectionGate,
  CollectionSave,
  StaleNotice
} from "@/inventory/collection-ui";
import { loadState } from "@/inventory/load-state";
import {
  brewLabel,
  EquipmentAssignment,
  EquipmentLabelEditor
} from "@/inventory/equipment-assignment";
import { EquipmentEditor } from "@/inventory/equipment-editor";
import {
  StockCard,
  StockFigure,
  StockLinkGroup,
  StockLinkRow,
  StockText,
  useStockStyles
} from "@/inventory/stock-ui";
import { useEquipment } from "@/inventory/use-equipment";
import { useInventoryChange } from "@/inventory/use-inventory-change";
import { useApiClient } from "@/providers/app-providers";
import { LineMenuButton } from "@/recipes/line-menu";
import { numberFormat } from "@/number-format";

/** The form on screen. It keeps the equipment as it was when the form opened. */
type Editor =
  | { mode: "details"; item?: EquipmentItem; total: number; occupied: number }
  | { mode: "assignment" | "label"; item: EquipmentItem; name: string };

/** Keyed by group, so an open form never carries over to other equipment. */
export default function EquipmentItemScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  return <EquipmentGroupScreen key={groupId} groupId={groupId} />;
}

function EquipmentGroupScreen({ groupId }: { groupId: string }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const api = useApiClient();
  const styles = useStockStyles();
  const change = useInventoryChange("equipment");
  const adding = groupId === "new";
  const [editor, setEditor] = useState<Editor | null>(
    adding ? { mode: "details", total: 1, occupied: 0 } : null
  );
  // Removing the last of a kind leaves the page once it is confirmed.
  const [removingLast, setRemovingLast] = useState(false);
  const { data, refetch, error, isPending, isFetching } = useEquipment();
  useFocusEffect(
    useCallback(() => {
      void refetch({ cancelRefetch: false });
    }, [refetch])
  );
  const loaded = loadState({ data, error });
  const allowed = data?.can_manage === true && loaded !== "failed";
  const group = groupEquipment(data?.equipment ?? []).find(
    ({ id }) => id === groupId
  );
  const untitled = t("equipment.untitledBrew");
  const number = numberFormat(i18n.language, { maximumFractionDigits: 6 });
  const disabled = change.busy || change.retryOnly || isFetching;
  const occupied = group ? group.total - group.available : 0;

  function open(next: Editor) {
    change.clear();
    setEditor(next);
  }

  function close() {
    change.clear();
    if (adding) router.back();
    else setEditor(null);
  }

  function save(
    request: (() => Promise<unknown>) | null,
    done = () => setEditor(null)
  ) {
    if (allowed)
      void change.save(request, done, () => {
        if (!adding) setEditor(null);
      });
  }

  function saveDetails(
    item: EquipmentItem | undefined,
    input: CreateEquipmentRequestBody | null
  ) {
    const done = adding ? () => router.back() : undefined;
    if (!input) {
      save(null, done);
      return;
    }
    save(
      () =>
        item
          ? api.updateEquipment(item.id, { ...input, action: "edit_group" })
          : api.createEquipment(input),
      done
    );
  }

  function saveUnit(
    item: EquipmentItem,
    input: UpdateEquipmentRequestBody | null
  ) {
    save(input ? () => api.updateEquipment(item.id, input) : null);
  }

  function archive(item: EquipmentItem, name: string, wholeGroup: boolean) {
    Alert.alert(
      t("equipment.removeTitle"),
      t("equipment.removeDescription", { name }),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("equipment.remove"),
          style: "destructive",
          onPress: () => {
            const last = wholeGroup || group?.total === 1;
            const input = {
              action: wholeGroup ? "archive_group" : "archive",
              operation_id: randomUUID()
            } as const;
            setRemovingLast(last);
            save(
              () => api.updateEquipment(item.id, input),
              last ? () => router.back() : undefined
            );
          }
        }
      ]
    );
  }

  function form() {
    if (editor?.mode === "details")
      return (
        <EquipmentEditor
          item={editor.item}
          total={editor.total}
          occupied={editor.occupied}
          busy={change.busy}
          retryOnly={change.retryOnly}
          error={change.error}
          onSave={(input) => saveDetails(editor.item, input)}
          onCancel={close}
        />
      );
    if (editor?.mode === "assignment")
      return (
        <EquipmentAssignment
          item={editor.item}
          name={editor.name}
          brews={data?.brews ?? []}
          busy={change.busy}
          retryOnly={change.retryOnly}
          error={change.error}
          onSave={(input) => saveUnit(editor.item, input)}
          onCancel={close}
        />
      );
    if (editor?.mode === "label")
      return (
        <EquipmentLabelEditor
          item={editor.item}
          busy={change.busy}
          retryOnly={change.retryOnly}
          error={change.error}
          onSave={(input) => saveUnit(editor.item, input)}
          onCancel={close}
        />
      );
    return null;
  }

  function details() {
    if (!group)
      return (
        <StockText kind="muted">{t("equipment.errors.NOT_FOUND")}</StockText>
      );
    const { item, units, total, available } = group;
    const vessel = item.type === "vessel";
    const single = units[0];
    const canAssign = (unit: EquipmentItem) =>
      Boolean(unit.brew) || Boolean(data?.brews.length);
    const singleName = single.label || item.name;
    return (
      <>
        {loaded === "stale" ? (
          <StaleNotice retry={() => void refetch()} />
        ) : null}
        <StockCard>
          <StockFigure
            label={t(vessel ? "equipment.vessel" : "equipment.tool")}
            value={
              vessel
                ? t("mobileInventory.availableOf", { available, total })
                : t("mobileInventory.equipmentCount", { count: total })
            }
          />
          {item.capacity ? (
            <StockText>
              {number.format(item.capacity.value)}{" "}
              {t(`equipment.units.${item.capacity.unit}`)}
            </StockText>
          ) : null}
          {total === 1 && single.label ? (
            <StockText>{single.label}</StockText>
          ) : null}
          {vessel && total === 1 ? (
            <StockText kind="muted">
              {single.brew
                ? t("mobileInventory.equipmentCurrentBrew", {
                    name: brewLabel(single.brew, untitled)
                  })
                : t("equipment.notAssigned")}
            </StockText>
          ) : null}
          {item.notes ? <StockText kind="muted">{item.notes}</StockText> : null}
        </StockCard>
        {change.retryOnly ? (
          <CollectionSave
            {...change}
            label="equipment.remove"
            onSave={() =>
              save(null, removingLast ? () => router.back() : undefined)
            }
          />
        ) : change.error ? (
          <StockText kind="error">{change.error}</StockText>
        ) : null}
        {vessel && total === 1 ? (
          <>
            <Button
              primary
              label={t(
                single.brew
                  ? "mobileInventory.changeAssignment"
                  : "equipment.assignment"
              )}
              disabled={disabled || !canAssign(single)}
              onPress={() =>
                open({ mode: "assignment", item: single, name: singleName })
              }
            />
            {canAssign(single) ? null : (
              <StockText kind="muted">
                {t("mobileInventory.noOngoingBrews")}
              </StockText>
            )}
          </>
        ) : null}
        {total > 1 ? (
          <>
            <StockText kind="heading">
              {t("mobileInventory.individualItems")}
            </StockText>
            <StockLinkGroup>
              {units.map((unit, index) => {
                const name =
                  unit.label || t("equipment.unitLabel", { number: index + 1 });
                return (
                  <View
                    key={unit.id}
                    style={[
                      styles.listRow,
                      styles.listTop,
                      index > 0 && styles.listDivider
                    ]}
                  >
                    <View style={styles.rowName}>
                      <StockText>{name}</StockText>
                      {vessel ? (
                        <StockText kind="muted">
                          {unit.brew
                            ? t("mobileInventory.inBrew", {
                                name: brewLabel(unit.brew, untitled)
                              })
                            : t("equipment.available")}
                        </StockText>
                      ) : null}
                    </View>
                    {vessel ? (
                      <Button
                        label={t(
                          unit.brew
                            ? "mobileInventory.changeBrew"
                            : "mobileInventory.assign"
                        )}
                        accessibilityLabel={t("equipment.assignmentTitle", {
                          name
                        })}
                        disabled={disabled || !canAssign(unit)}
                        onPress={() =>
                          open({ mode: "assignment", item: unit, name })
                        }
                      />
                    ) : null}
                    <LineMenuButton
                      name={name}
                      disabled={disabled}
                      actions={[
                        {
                          label: t("mobileInventory.editUnitLabel"),
                          onPress: () =>
                            open({ mode: "label", item: unit, name })
                        },
                        ...(unit.brew
                          ? []
                          : [
                              {
                                label: t("equipment.remove"),
                                destructive: true,
                                onPress: () => archive(unit, name, false)
                              }
                            ])
                      ]}
                    />
                  </View>
                );
              })}
            </StockLinkGroup>
          </>
        ) : null}
        <StockLinkGroup>
          <StockLinkRow
            first
            label={t("equipment.editTitle")}
            disabled={disabled}
            onPress={() => open({ mode: "details", item, total, occupied })}
          />
          {total === 1 && single.label ? (
            <StockLinkRow
              label={t("mobileInventory.editUnitLabel")}
              disabled={disabled}
              onPress={() =>
                open({ mode: "label", item: single, name: singleName })
              }
            />
          ) : null}
          {occupied === 0 ? (
            <StockLinkRow
              destructive
              label={t("equipment.remove")}
              accessibilityLabel={t("equipment.removeNamed", {
                name: item.name
              })}
              disabled={disabled}
              onPress={() => archive(item, item.name, total > 1)}
            />
          ) : null}
        </StockLinkGroup>
      </>
    );
  }

  return (
    <CalculatorScreen>
      <Stack.Screen
        options={{
          title: adding
            ? t("equipment.add")
            : (group?.item.name ?? t("equipment.title"))
        }}
      />
      <CollectionGate
        error={loaded === "failed"}
        pending={isPending}
        allowed={allowed}
        retry={() => void refetch()}
      >
        {editor ? form() : details()}
      </CollectionGate>
    </CalculatorScreen>
  );
}
