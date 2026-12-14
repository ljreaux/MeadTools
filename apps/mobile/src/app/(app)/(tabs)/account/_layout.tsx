import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { SideInset } from "@/layout/side-inset";

export default function AccountLayout() {
  const { t } = useTranslation();

  return (
    <SideInset>
      <Stack>
        <Stack.Screen name="index" options={{ title: t("mobileNav.account") }} />
        <Stack.Screen name="chat" options={{ title: t("mobileChat.title") }} />
        <Stack.Screen name="conversations" options={{ title: t("mobileChat.conversations") }} />
        <Stack.Screen name="conversation/[conversationId]" options={{ title: t("mobileChat.conversation") }} />
      </Stack>
    </SideInset>
  );
}
