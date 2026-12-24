import { useInfiniteQuery } from "@tanstack/react-query";
import { ActivityIndicator, View } from "react-native";
import { useTranslation } from "react-i18next";

import { spacing } from "@meadtools/design-tokens";

import { Button } from "@/components/button";
import { creditActivityLabelKey } from "@/chat/credit-activity";
import { useThemeColors } from "@/hooks/useThemeColors";
import { StockCard, StockHistoryRow, StockText } from "@/inventory/stock-ui";
import { numberFormat } from "@/number-format";
import { useApiClient } from "@/providers/app-providers";

/**
 * Prompt-credit history, beside the balance in Account. It used to open AI
 * chat; chat now opens straight to a new conversation. Reading it sends no
 * model turn.
 */
export function CreditActivityCard({ userId }: { userId: number }) {
  const api = useApiClient();
  const { colors } = useThemeColors();
  const { t, i18n } = useTranslation();
  const wallet = useInfiniteQuery({
    queryKey: ["chat-credit-activity", userId],
    queryFn: ({ pageParam }) =>
      api.getCreditActivity({ cursor: pageParam, limit: 20 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false
  });
  const latest = wallet.data?.pages[0];
  const activities = Array.from(
    new Map(
      wallet.data?.pages.flatMap((page) =>
        page.activities.map(
          (activity) => [activity.operationId, activity] as const
        )
      )
    ).values()
  );
  const format = numberFormat(i18n.language);
  const dateFormat = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short"
  });

  return (
    <View style={{ gap: spacing.sm }}>
      <StockText kind="heading">{t("credits.activity")}</StockText>
      <StockCard>
        {wallet.isPending ? (
          <ActivityIndicator
            accessibilityLabel={t("mobileAccount.loadingCredits")}
            color={colors.accent}
          />
        ) : null}
        {wallet.isError ? (
          <StockText kind="error">{t("credits.loadFailed")}</StockText>
        ) : null}
        {latest && latest.availableCredits < 0 ? (
          <StockText kind="error">{t("mobileChat.negativeBalance")}</StockText>
        ) : null}
        {latest && !activities.length ? (
          <StockText kind="muted">{t("credits.noActivity")}</StockText>
        ) : null}
        {activities.map((activity, index) => (
          <StockHistoryRow
            key={activity.operationId}
            first={index === 0}
            title={t(creditActivityLabelKey(activity))}
            value={`${activity.creditsDelta >= 0 ? "+" : "−"}${format.format(Math.abs(activity.creditsDelta))}`}
            details={[dateFormat.format(new Date(activity.occurredAt))]}
          />
        ))}
        {wallet.hasNextPage ? (
          <Button
            label={
              wallet.isFetchNextPageError
                ? t("mobileAccount.retry")
                : t("credits.loadMore")
            }
            disabled={wallet.isFetching}
            onPress={() => {
              void wallet.fetchNextPage();
            }}
          />
        ) : null}
        {wallet.isFetchingNextPage ? (
          <ActivityIndicator
            accessibilityLabel={t("credits.loadMore")}
            color={colors.accent}
          />
        ) : null}
      </StockCard>
    </View>
  );
}
