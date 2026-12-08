import { router } from "expo-router";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ActivityIndicator } from "react-native";
import { useTranslation } from "react-i18next";

import { CalculatorScreen } from "@/components/calculator-ui";
import { useThemeColors } from "@/hooks/useThemeColors";
import { StockButton, StockCard, StockHistoryRow, StockText } from "@/inventory/stock-ui";
import { useApiClient, useSession } from "@/providers/app-providers";
import { creditActivityLabelKey } from "@/chat/credit-activity";

export default function ChatScreen() {
  const { session } = useSession();
  return session ? <ChatAccount key={session.id} userId={session.id} /> : null;
}

function ChatAccount({ userId }: { userId: number }) {
  const api = useApiClient();
  const { colors } = useThemeColors();
  const { t, i18n } = useTranslation();
  const access = useQuery({
    queryKey: ["chat-access", userId],
    queryFn: () => api.getChatAccess(),
    staleTime: 5_000,
    retry: false
  });
  // Wallet history belongs to the signed-in account, including when chat access
  // is unavailable or restricted. Neither request sends a model turn.
  const wallet = useInfiniteQuery({
    queryKey: ["chat-credit-activity", userId],
    queryFn: ({ pageParam }) => api.getCreditActivity({ cursor: pageParam, limit: 20 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    retry: false
  });
  const latest = wallet.data?.pages[0];
  const activities = Array.from(new Map(wallet.data?.pages.flatMap((page) =>
    page.activities.map((activity) => [activity.operationId, activity] as const)
  )).values());
  const format = new Intl.NumberFormat(i18n.language);
  const dateFormat = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" });

  return (
    <CalculatorScreen>
      <StockButton
        label={t("credits.refresh")}
        disabled={access.isFetching || wallet.isFetching}
        onPress={() => { void access.refetch(); void wallet.refetch(); }}
      />
      <StockCard>
        <StockText kind="heading">{t("mobileChat.title")}</StockText>
        {access.isPending ? <ActivityIndicator accessibilityLabel={t("mobileChat.loadingAccess")} color={colors.accent} /> : null}
        {access.isError ? <StockText kind="error">{t("mobileChat.accessError")}</StockText> : null}
        {!access.isError && access.data ? (
          <StockText>
            {access.data.paymentRestricted
              ? t("chatbotTest.paymentReviewDescription")
              : access.data.chatEnabled
                ? t("mobileChat.accessEnabled")
                : t("mobileChat.accessUnavailable")}
          </StockText>
        ) : null}
        {!access.isError && access.data?.chatEnabled && !access.data.paymentRestricted ? (
          <StockButton label={t("mobileChat.conversations")} onPress={() => router.push("/(app)/(tabs)/account/conversations")} />
        ) : null}
      </StockCard>
      <StockCard>
        <StockText kind="heading">{t("credits.title")}</StockText>
        <StockText kind="muted">{t("credits.description")}</StockText>
        {wallet.isPending ? <ActivityIndicator accessibilityLabel={t("mobileAccount.loadingCredits")} color={colors.accent} /> : null}
        {latest ? <StockText>{t("credits.available")}: {format.format(latest.availableCredits)}</StockText> : null}
        {latest && latest.availableCredits < 0 ? <StockText kind="error">{t("mobileChat.negativeBalance")}</StockText> : null}
        {wallet.isError ? <StockText kind="error">{t("credits.loadFailed")}</StockText> : null}
        <StockText kind="heading">{t("credits.activity")}</StockText>
        {latest && !activities.length ? <StockText kind="muted">{t("credits.noActivity")}</StockText> : null}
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
          <StockButton
            label={wallet.isFetchNextPageError ? t("mobileAccount.retry") : t("credits.loadMore")}
            disabled={wallet.isFetching}
            onPress={() => { void wallet.fetchNextPage(); }}
          />
        ) : null}
        {wallet.isFetchingNextPage ? <ActivityIndicator accessibilityLabel={t("credits.loadMore")} color={colors.accent} /> : null}
      </StockCard>
    </CalculatorScreen>
  );
}
