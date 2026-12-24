import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { brewTimelineDetail } from "@meadtools/brew-domain/timeline";
import type { BrewActionProposal } from "@meadtools/brew-domain/action-proposal";
import { brewActionEntryInput } from "@meadtools/chat-domain";
import { timelineDetailText } from "@/brews/brew-timeline-summary";
import { AppSymbol } from "@/components/app-symbol";
import { Button } from "@/components/button";
import { useThemeColors } from "@/hooks/useThemeColors";
import { numberFormat } from "@/number-format";
import { useApiClient } from "@/providers/app-providers";
import { useChatStyles } from "./chat-ui";

/**
 * A brew entry the assistant drafted. Nothing is saved until the brewer
 * confirms. `entryId` stays the same for one draft, so trying again after a
 * lost reply can't add the entry twice.
 */
export function ChatBrewActionCard({
  userId,
  proposal,
  entryId,
  disabled
}: {
  userId: number;
  proposal: BrewActionProposal;
  entryId: string;
  disabled: boolean;
}) {
  const api = useApiClient();
  const client = useQueryClient();
  const styles = useChatStyles();
  const { colors } = useThemeColors();
  const { t, i18n } = useTranslation();
  const { entry, target } = proposal;
  const save = useMutation({
    retry: false,
    mutationFn: () =>
      api.createBrewEntry(
        target.brewId,
        brewActionEntryInput(proposal, entryId)
      ),
    onSuccess: () => {
      void client.invalidateQueries({
        queryKey: ["brew", userId, target.brewId]
      });
      void client.invalidateQueries({ queryKey: ["brews", userId] });
    }
  });

  const detail = brewTimelineDetail(
    entry.type === "STAGE_CHANGE"
      ? { type: entry.type, data: { to: entry.stage_to } }
      : entry
  );
  const starting =
    entry.type === "VOLUME" ? entry.data.startingLiters : undefined;
  const rows = [
    [t("mobileChat.brewEntry.brew"), target.brewLabel],
    [
      t("mobileChat.brewEntry.type"),
      t(`mobileBrews.timeline.types.${entry.type}`)
    ],
    entry.type === "ADDITION"
      ? [
          t("mobileBrews.addEntry.addition.kindLabel"),
          t(`mobileChat.brewEntry.kinds.${entry.data.kind}`)
        ]
      : null,
    detail
      ? [
          t("mobileChat.brewEntry.value"),
          timelineDetailText(detail, "SG", t, i18n.language)
        ]
      : null,
    starting
      ? [
          t("mobileChat.brewEntry.startingVolume"),
          `${numberFormat(i18n.language, { maximumFractionDigits: 2 }).format(starting)} L`
        ]
      : null,
    entry.title ? [t("mobileChat.brewEntry.title"), entry.title] : null,
    entry.note ? [t("mobileChat.brewEntry.note"), entry.note] : null,
    [
      t("mobileChat.brewEntry.date"),
      entry.datetime
        ? new Intl.DateTimeFormat(i18n.language, {
            dateStyle: "medium",
            timeStyle: "short"
          }).format(new Date(entry.datetime))
        : t("mobileChat.brewEntry.dateNow")
    ]
  ].filter((row): row is [string, string] => Boolean(row?.[1]));

  return (
    <View style={styles.offerCard}>
      <View style={styles.draftHeader}>
        <AppSymbol
          name={{ ios: "square.and.pencil", android: "edit_note" }}
          size={18}
          tintColor={colors.text}
        />
        <Text accessibilityRole="header" style={styles.draftTitle}>
          {t("mobileChat.brewEntry.heading")}
        </Text>
      </View>
      {rows.map(([label, value]) => (
        <View key={label} accessible style={styles.offerRow}>
          <Text style={styles.offerRowLabel}>{label}</Text>
          <Text style={styles.offerRowValue}>{value}</Text>
        </View>
      ))}
      {entry.type === "ADDITION" ? (
        <Text style={styles.caption}>
          {t("mobileChat.brewEntry.inventoryNote")}
        </Text>
      ) : null}
      {save.isError ? (
        <Text
          accessibilityRole="alert"
          style={[styles.statusText, styles.errorText]}
        >
          {t("mobileChat.brewEntry.failed")}
        </Text>
      ) : null}
      {save.isSuccess ? (
        <>
          <Text accessibilityLiveRegion="polite" style={styles.offerLabel}>
            {t("mobileChat.brewEntry.saved")}
          </Text>
          <Button
            label={t("mobileChat.brewEntry.open")}
            onPress={() =>
              router.push({
                pathname: "/(app)/(tabs)/brews/[id]",
                params: { id: target.brewId }
              })
            }
          />
        </>
      ) : (
        <Button
          primary
          disabled={disabled || save.isPending}
          onPress={() => save.mutate()}
          label={t(
            save.isPending
              ? "mobileBrews.addEntry.saving"
              : save.isError
                ? "mobileChat.brewEntry.retry"
                : "mobileBrews.addEntry.save"
          )}
        />
      )}
    </View>
  );
}
