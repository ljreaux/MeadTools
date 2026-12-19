import { AccountScrollScreen, ProfileSettings } from "@/account/account-sections";
import { useSession } from "@/providers/app-providers";

export default function AccountProfileScreen() {
  const { session } = useSession();
  return (
    <AccountScrollScreen queryKeys={["account-profile"]}>
      {session ? <ProfileSettings key={session.id} userId={session.id} email={session.email} /> : null}
    </AccountScrollScreen>
  );
}
