import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import type { BrewTimelineItem } from "@meadtools/brew-domain";
import { toBrix } from "@meadtools/core/gravity";
import {
  colorThemes,
  radii,
  spacing,
  typography
} from "@meadtools/design-tokens";

import { useThemeColors } from "@/hooks/useThemeColors";
import { numberFormat } from "@/number-format";

/**
 * One brew timeline entry's text: its type and stage, when it happened, what
 * was recorded and its note. Shared by a brewer's own brew page and the
 * read-only public brew page.
 */
export function BrewTimelineSummary({
  item,
  gravityUnit,
  accessible = true
}: {
  item: BrewTimelineItem;
  gravityUnit: "SG" | "BRIX";
  /** False when the row around it already groups its content for screen readers. */
  accessible?: boolean;
}) {
  const { colors } = useThemeColors();
  const styles = timelineStyles(colors);
  const { t, i18n } = useTranslation();
  const date = new Date(item.datetime);
  const timestamp = Number.isNaN(date.getTime())
    ? t("mobileBrews.timeline.dateUnavailable")
    : new Intl.DateTimeFormat(i18n.language, {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(date);
  const typeLabel = t(`mobileBrews.timeline.types.${item.type}`, {
    defaultValue: t("mobileBrews.timeline.activity")
  });
  const detail = timelineDetailText(item.detail, gravityUnit, t, i18n.language);
  const showTitle = item.title && !detail && item.title !== typeLabel;

  return (
    <View accessible={accessible} style={styles.summary}>
      <View style={styles.top}>
        <Text style={styles.type}>
          {typeLabel}
          {item.stage ? (
            <Text
              style={styles.stage}
            >{` · ${t(`brewStage.${item.stage}`)}`}</Text>
          ) : null}
        </Text>
        <Text style={styles.date}>{timestamp}</Text>
      </View>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      {showTitle ? <Text style={styles.detail}>{item.title}</Text> : null}
      {item.note ? <Text style={styles.note}>{item.note}</Text> : null}
    </View>
  );
}

export function timelineDetailText(
  detail: BrewTimelineItem["detail"],
  gravityUnit: "SG" | "BRIX",
  t: ReturnType<typeof useTranslation>["t"],
  language: string
): string | null {
  if (!detail) return null;
  const number = numberFormat(language, { maximumFractionDigits: 2 });
  switch (detail.kind) {
    case "gravity": {
      const value =
        gravityUnit === "BRIX"
          ? `${numberFormat(language, { maximumFractionDigits: 1 }).format(toBrix(detail.value))} °Bx`
          : `${numberFormat(language, { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(detail.value)} SG`;
      return `${t(`mobileBrews.timeline.roles.${detail.role}`)}: ${value}`;
    }
    case "temperature":
      return `${number.format(detail.value)} °${detail.unit}`;
    case "ph":
      return `pH ${number.format(detail.value)}`;
    case "volume":
      return `${number.format(detail.value)} ${detail.unit}${
        detail.packages !== null
          ? ` · ${t("mobileBrews.timeline.packages", { count: detail.packages })}`
          : ""
      }`;
    case "addition": {
      const amount =
        detail.amount === null
          ? null
          : `${number.format(detail.amount)}${detail.unit ? ` ${detail.unit}` : ""}`;
      return [detail.name, amount].filter(Boolean).join(" · ") || null;
    }
    case "stage":
      return detail.to
        ? `${detail.from ? `${t(`brewStage.${detail.from}`)} → ` : ""}${t(`brewStage.${detail.to}`)}`
        : null;
  }
}

/** The card style of a timeline row, for the rows around the summary. */
export function timelineStyles(colors: typeof colorThemes.light) {
  return StyleSheet.create({
    row: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.md,
      borderWidth: 1,
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm
    },
    summary: { gap: spacing.xs },
    top: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: spacing.sm
    },
    type: {
      color: colors.text,
      fontSize: typography.size.body,
      fontWeight: typography.weight.bold
    },
    date: { color: colors.textMuted, fontSize: typography.size.caption },
    stage: {
      color: colors.textMuted,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.regular
    },
    detail: { color: colors.text, fontSize: typography.size.body },
    note: { color: colors.textMuted, fontSize: typography.size.body }
  });
}
