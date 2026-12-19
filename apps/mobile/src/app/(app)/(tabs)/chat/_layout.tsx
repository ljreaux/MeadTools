import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { AccountButton } from "@/account/account-button";
import { SideInset } from "@/layout/side-inset";

export default function ChatLayout() {
  const { t } = useTranslation();

  return (
    <SideInset>
      <Stack>
        <Stack.Screen name="index" options={{ title: t("mobileChat.title"), headerLeft: () => <AccountButton /> }} />
        <Stack.Screen name="conversations" options={{ title: t("mobileChat.conversations") }} />
        <Stack.Screen name="conversation/[conversationId]" options={{ title: t("mobileChat.conversation") }} />
      </Stack>
    </SideInset>
  );
}
