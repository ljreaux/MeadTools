import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ActivityIndicator } from "react-native";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/button";
import { CalculatorScreen } from "@/components/calculator-ui";
import { useThemeColors } from "@/hooks/useThemeColors";
import { StockCard, StockText } from "@/inventory/stock-ui";
import { useApiClient, useSession } from "@/providers/app-providers";

/** Direct routes have the same access gate as the chat entry point. */
export function ChatAccessBoundary({
  userId,
  children
}: {
  userId: number;
  children: ReactNode;
}) {
  const api = useApiClient();
  const { colors } = useThemeColors();
  const { t } = useTranslation();
  const { sessionExpired, signOut } = useSession();
  const access = useQuery({
    queryKey: ["chat-access", userId],
    queryFn: () => api.getChatAccess(),
    staleTime: 5_000,
    refetchOnMount: "always",
    retry: false
  });
  const expired = access.isError && sessionExpired;
  if (
    access.data?.chatEnabled &&
    !access.data.paymentRestricted &&
    !access.isError
  )
    return children;
  return (
    <CalculatorScreen>
      <StockCard>
        {access.isPending ? (
          <ActivityIndicator
            accessibilityLabel={t("mobileChat.loadingAccess")}
            color={colors.accent}
          />
        ) : (
          <>
            <StockText kind={access.isError ? "error" : "body"}>
              {access.isError
                ? t(
                    expired
                      ? "mobileBrews.sessionExpiredTitle"
                      : "mobileChat.accessError"
                  )
                : access.data?.paymentRestricted
                  ? t("chatbotTest.paymentReviewDescription")
                  : t("mobileChat.accessUnavailable")}
            </StockText>
            {expired ? (
              <Button
                label={t("mobileBrews.signInAgain")}
                onPress={() => void signOut({ expired: true })}
              />
            ) : (
              <Button
                label={t("credits.refresh")}
                disabled={access.isFetching}
                onPress={() => {
                  void access.refetch();
                }}
              />
            )}
          </>
        )}
      </StockCard>
    </CalculatorScreen>
  );
}
