import { View } from "react-native";

import { spacing } from "@meadtools/design-tokens";

import { AccountScrollScreen, AccountStatus } from "@/account/account-sections";
import { CreditActivityCard } from "@/account/credit-activity-card";
import { useSession } from "@/providers/app-providers";

export default function AccountPremiumScreen() {
  const { session } = useSession();
  return (
    <AccountScrollScreen queryKeys={["account-premium", "account-credits", "chat-credit-activity"]}>
      {session ? (
        <View key={session.id} style={{ gap: spacing.lg }}>
          <AccountStatus userId={session.id} />
          <CreditActivityCard userId={session.id} />
        </View>
      ) : null}
    </AccountScrollScreen>
  );
}
