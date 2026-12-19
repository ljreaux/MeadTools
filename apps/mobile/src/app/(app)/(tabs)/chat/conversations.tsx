import { Stack } from "expo-router";
import { useTranslation } from "react-i18next";

import { ChatAccessBoundary } from "@/chat/access-boundary";
import { ChatIconButton } from "@/chat/chat-ui";
import { ConversationList, startNewConversation } from "@/chat/conversation-list";
import { CalculatorScreen } from "@/components/calculator-ui";
import { useSession } from "@/providers/app-providers";

/** Past conversations on phones; expanded windows show them beside the thread. */
export default function ConversationsScreen() {
  const { session } = useSession();
  const { t } = useTranslation();
  return session ? (
    <ChatAccessBoundary key={session.id} userId={session.id}>
      <Stack.Screen options={{
        headerRight: () => (
          <ChatIconButton label={t("mobileChat.newConversation")} icon={{ ios: "square.and.pencil", android: "edit_square" }}
            onPress={startNewConversation} />
        )
      }} />
      <CalculatorScreen>
        <ConversationList userId={session.id} />
      </CalculatorScreen>
    </ChatAccessBoundary>
  ) : null;
}
