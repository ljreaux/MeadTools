import { router, Stack } from "expo-router";
import { AppSymbol } from "@/components/app-symbol";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ActivityIndicator, Text, View } from "react-native";
import { useTranslation } from "react-i18next";

import { ChatIconButton, useChatStyles } from "@/chat/chat-ui";
import { CalculatorScreen } from "@/components/calculator-ui";
import { useThemeColors } from "@/hooks/useThemeColors";
import { StockButton, StockCard, StockHistoryRow, StockText } from "@/inventory/stock-ui";
import { useApiClient, useSession } from "@/providers/app-providers";
import { creditActivityLabelKey } from "@/chat/credit-activity";
import { numberFormat } from "@/number-format";

export default function ChatScreen() {
  const { session } = useSession();
  return session ? <ChatAccount key={session.id} userId={session.id} /> : null;
}

function ChatAccount({ userId }: { userId: number }) {
  const styles = useChatStyles();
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
  const format = numberFormat(i18n.language);
  const dateFormat = new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium", timeStyle: "short" });

  return (
    <CalculatorScreen>
      <Stack.Screen options={{
        headerRight: () => (
          <ChatIconButton label={t("credits.refresh")} icon={{ ios: "arrow.clockwise", android: "refresh" }}
            disabled={access.isFetching || wallet.isFetching} onPress={() => { void access.refetch(); void wallet.refetch(); }} />
        )
      }} />
      <StockCard>
        <View style={styles.draftHeader}>
          <View style={styles.listIcon}>
            <AppSymbol name={{ ios: "bubble.left.and.text.bubble.right", android: "forum" }} size={18} tintColor={colors.text} />
          </View>
          <Text accessibilityRole="header" style={styles.draftTitle}>{t("mobileChat.assistant")}</Text>
        </View>
        {access.isPending ? <ActivityIndicator accessibilityLabel={t("mobileChat.loadingAccess")} color={colors.accent} /> : null}
        {access.isError ? <StockText kind="error">{t("mobileChat.accessError")}</StockText> : null}
        {!access.isError && access.data ? (
          <Text style={styles.caption}>
            {access.data.paymentRestricted
              ? t("chatbotTest.paymentReviewDescription")
              : access.data.chatEnabled
                ? t("chatbotTest.emptyState")
                : t("mobileChat.accessUnavailable")}
          </Text>
        ) : null}
        {!access.isError && access.data?.chatEnabled && !access.data.paymentRestricted ? (
          <StockButton label={t("mobileChat.conversations")} primary onPress={() => router.push("/(app)/(tabs)/account/conversations")} />
        ) : null}
      </StockCard>
      <StockCard>
        <StockText kind="muted">{t("credits.available")}</StockText>
        {wallet.isPending ? <ActivityIndicator accessibilityLabel={t("mobileAccount.loadingCredits")} color={colors.accent} /> : null}
        {latest ? <Text style={styles.balance}>{format.format(latest.availableCredits)}</Text> : null}
        {latest && latest.availableCredits < 0 ? <StockText kind="error">{t("mobileChat.negativeBalance")}</StockText> : null}
        {wallet.isError ? <StockText kind="error">{t("credits.loadFailed")}</StockText> : null}
      </StockCard>
      <StockText kind="heading">{t("credits.activity")}</StockText>
      <StockCard>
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
