import { AccountScrollScreen, AccountStatus } from "@/account/account-sections";
import { useSession } from "@/providers/app-providers";

export default function AccountPremiumScreen() {
  const { session } = useSession();
  return (
    <AccountScrollScreen queryKeys={["account-premium", "account-credits"]}>
      {session ? <AccountStatus key={session.id} userId={session.id} /> : null}
    </AccountScrollScreen>
  );
}
