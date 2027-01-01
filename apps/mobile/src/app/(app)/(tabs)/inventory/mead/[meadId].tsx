import { useQuery } from "@tanstack/react-query";
import { randomUUID } from "expo-crypto";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import { useTranslation } from "react-i18next";

import { finishedMeadTotals } from "@meadtools/inventory-domain";

import { Button } from "@/components/button";
import { CalculatorScreen } from "@/components/calculator-ui";
import {
  CollectionGate,
  CollectionSave,
  StaleNotice,
  useBottleLabel
} from "@/inventory/collection-ui";
import { loadState } from "@/inventory/load-state";
import {
  MeadEditor,
  type MeadAction,
  type MeadChange
} from "@/inventory/mead-editor";
import {
  StockCard,
  StockFigure,
  StockHistoryRow,
  StockLinkGroup,
  StockLinkRow,
  StockText,
  useStockStyles
} from "@/inventory/stock-ui";
import { useFinishedMeads } from "@/inventory/use-collections";
import { useInventoryChange } from "@/inventory/use-inventory-change";
import { useApiClient, useSession } from "@/providers/app-providers";
import { numberFormat } from "@/number-format";

/** Keyed by mead, so an open form never carries over to another mead. */
export default function FinishedMeadScreen() {
  const { meadId } = useLocalSearchParams<{ meadId: string }>();
  return <MeadScreen key={meadId} meadId={meadId} />;
}

function MeadScreen({ meadId }: { meadId: string }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const styles = useStockStyles();
  const label = useBottleLabel();
  const api = useApiClient();
  const { session } = useSession();
  const adding = meadId === "new";
  const overview = useFinishedMeads();
  const allowed =
    overview.data?.can_manage === true && loadState(overview) !== "failed";
  const history = useQuery({
    queryKey: ["finished-mead", session?.id, meadId],
    queryFn: () => api.getFinishedMead(meadId),
    enabled: allowed && !adding,
    refetchOnMount: "always"
  });
  const [action, setAction] = useState<MeadAction | null>(
    adding ? "add" : null
  );
  const change = useInventoryChange("meads");
  const mead = history.data?.mead;
  const waiting = history.isFetching || change.busy;
  const date = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short"
  });
  const delta = numberFormat(i18n.language, { signDisplay: "exceptZero" });

  const loads = [
    loadState(overview),
    ...(allowed && !adding ? [loadState(history)] : [])
  ];
  const retryLoad = () =>
    void Promise.all(
      [overview, ...(adding ? [] : [history])]
        .filter(({ isError }) => isError)
        .map(({ refetch }) => refetch())
    );

  function open(next: MeadAction) {
    change.clear();
    setAction(next);
  }

  function save(input: MeadChange | null) {
    if (!allowed) return;
    void change.save(
      input
        ? () =>
            "mead" in input
              ? api.createFinishedMead(input)
              : api.updateFinishedMead(meadId, input)
        : null,
      () => {
        if (adding) router.back();
        else setAction(null);
      },
      () => {
        if (!adding) setAction(null);
      }
    );
  }

  function archive(retry = false) {
    if (!allowed || !mead) return;
    const perform = () => {
      const input = {
        action: "archive",
        expected_revision: mead.revision,
        operation_id: randomUUID()
      } as const;
      void change.save(
        retry ? null : () => api.updateFinishedMead(meadId, input),
        () => router.back(),
        () => setAction(null)
      );
    };
    if (retry) {
      perform();
      return;
    }
    Alert.alert(
      t("inventory.meads.archiveTitle"),
      t("inventory.meads.archiveDescription", { name: mead.name }),
      [
        { text: t("cancel"), style: "cancel" },
        {
          text: t("inventory.meads.archive"),
          style: "destructive",
          onPress: perform
        }
      ]
    );
  }

  return (
    <CalculatorScreen>
      <Stack.Screen
        options={{
          title: adding
            ? t("inventory.meads.add")
            : (mead?.name ?? t("inventory.meads.title"))
        }}
      />
      <CollectionGate
        error={loads.includes("failed")}
        pending={
          overview.isPending ||
          (allowed && !adding && !history.isFetchedAfterMount)
        }
        allowed={allowed}
        retry={retryLoad}
      >
        {action ? (
          <MeadEditor
            key={action}
            action={action}
            mead={mead}
            busy={change.busy}
            retryOnly={change.retryOnly}
            error={change.error}
            onSave={save}
            onCancel={() => {
              change.clear();
              if (adding) router.back();
              else setAction(null);
            }}
          />
        ) : mead && history.data ? (
          <>
            {loads.includes("stale") ? <StaleNotice retry={retryLoad} /> : null}
            <StockCard>
              <StockFigure
                label={t("inventory.meads.onHand")}
                value={t("inventory.meads.bottleCount", {
                  count: finishedMeadTotals(mead.bottles).bottles
                })}
              />
              {mead.bottles.map((bottle) => (
                <StockText key={bottle.id}>
                  {label(bottle)} ·{" "}
                  {t("inventory.meads.remaining", { count: bottle.quantity })}
                </StockText>
              ))}
              {mead.notes ? (
                <StockText kind="muted">{mead.notes}</StockText>
              ) : null}
            </StockCard>
            {change.retryOnly ? (
              <CollectionSave
                {...change}
                label="inventory.meads.archive"
                onSave={() => archive(true)}
              />
            ) : (
              <>
                {change.error ? (
                  <StockText kind="error">{change.error}</StockText>
                ) : null}
                <View style={styles.row}>
                  <Button
                    grow
                    label={t("inventory.meads.actions.manual_use")}
                    onPress={() => open("manual_use")}
                    disabled={waiting || !mead.bottles.length}
                    primary
                  />
                  <Button
                    grow
                    label={t("inventory.meads.actions.receipt")}
                    onPress={() => open("receipt")}
                    disabled={waiting}
                  />
                </View>
                <StockLinkGroup>
                  <StockLinkRow
                    first
                    label={t("inventory.meads.actions.correction")}
                    onPress={() => open("correction")}
                    disabled={waiting || !mead.bottles.length}
                  />
                  <StockLinkRow
                    label={t("inventory.meads.actions.details")}
                    onPress={() => open("details")}
                    disabled={waiting}
                  />
                  <StockLinkRow
                    label={t("inventory.organization.organize")}
                    disabled={change.busy}
                    onPress={() =>
                      router.push({
                        pathname: "/inventory/organize/[targetId]",
                        params: {
                          targetId: mead.id,
                          kind: "mead",
                          name: mead.name
                        }
                      })
                    }
                  />
                  <StockLinkRow
                    destructive
                    label={t("inventory.meads.archive")}
                    onPress={() => archive()}
                    disabled={waiting}
                  />
                </StockLinkGroup>
              </>
            )}
            <StockText kind="heading">{t("inventory.history")}</StockText>
            {!history.data.adjustments.length ? (
              <StockText>{t("inventory.noHistory")}</StockText>
            ) : null}
            {history.data.adjustments.length ? (
              <StockCard>
                {history.data.adjustments.map((entry, index) => (
                  <StockHistoryRow
                    key={entry.id}
                    first={index === 0}
                    title={t(`inventory.meads.kinds.${entry.kind}`, {
                      defaultValue: t("inventory.stockChange")
                    })}
                    value={t("inventory.meads.bottleDelta", {
                      count: Math.abs(entry.delta),
                      amount: delta.format(entry.delta)
                    })}
                    details={[
                      label(entry),
                      t("mobileInventory.bottlesLeft", {
                        count: entry.balance_after
                      }),
                      date.format(new Date(entry.created_at)),
                      entry.source?.name
                    ]}
                    note={entry.note}
                  />
                ))}
              </StockCard>
            ) : null}
            {history.data.has_more ? (
              <StockText kind="muted">{t("inventory.recentHistory")}</StockText>
            ) : null}
          </>
        ) : null}
      </CollectionGate>
    </CalculatorScreen>
  );
}
