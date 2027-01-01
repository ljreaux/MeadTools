import { AccountScrollScreen, EmailPreferences } from "@/account/account-sections";
import { useSession } from "@/providers/app-providers";

export default function AccountNotificationsScreen() {
  const { session } = useSession();
  return (
    <AccountScrollScreen queryKeys={["account-release-email"]}>
      {session ? <EmailPreferences key={session.id} userId={session.id} /> : null}
    </AccountScrollScreen>
  );
}
