import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { AccountButton } from "@/account/account-button";
import { AccountRequired } from "@/account/account-required";
import { ConversationListPane } from "@/chat/conversation-list";
import { SplitLayout } from "@/layout/split-layout";
import { useSplitLayoutMode } from "@/layout/use-window-class";
import { useSession } from "@/providers/app-providers";

// A deep link to a conversation keeps the new-conversation screen behind it.
export const unstable_settings = { anchor: "index" };

export default function ChatLayout() {
  const { t } = useTranslation();
  const signedIn = useSession().session !== null;
  const split = useSplitLayoutMode() === "split" && signedIn;

  return (
    <SplitLayout
      stacked={!signedIn}
      titleAccessory={<AccountButton />}
      sections={[
        {
          rootPath: "/chat",
          detailPath: /^\/chat\/conversation\/([^/]+)$/,
          list: <ConversationListPane />,
          title: t("mobileNav.chat")
        }
      ]}
    >
      <Stack
        screenLayout={({ children }) => (
          <AccountRequired area="chat">{children}</AccountRequired>
        )}
        screenOptions={{ headerBackButtonDisplayMode: "minimal" }}
      >
        {/* The tab opens on a new conversation, ready to type. Beside the list
            on expanded windows the list holds the account button. */}
        <Stack.Screen
          name="index"
          options={{
            title: split
              ? t("mobileChat.newConversation")
              : t("mobileChat.title"),
            headerLeft: split ? undefined : () => <AccountButton />
          }}
        />
        <Stack.Screen
          name="conversations"
          options={{ title: t("mobileChat.conversations") }}
        />
        <Stack.Screen
          name="conversation/[conversationId]"
          options={{
            // The list beside a conversation is the way back, and switching
            // conversations swaps the pane in place.
            animation: split ? "none" : "default",
            headerBackVisible: !split,
            title: t("mobileChat.conversation")
          }}
        />
      </Stack>
    </SplitLayout>
  );
}
