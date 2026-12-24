import { router } from "expo-router";
import { use, useEffect } from "react";

import { AppReadyContext } from "@/providers/app-ready";
import { useSession } from "@/providers/app-providers";

/**
 * The app's start: Brews with an account, Tools without one, since the
 * calculators work at once and offline. After a session expires, sign-in
 * opens over it.
 */
export default function StartScreen() {
  const ready = use(AppReadyContext);
  const { session, takeSignInPrompt } = useSession();
  const signedIn = session !== null;

  useEffect(() => {
    if (!ready) return;
    router.replace(signedIn ? "/brews" : "/tools");
    if (takeSignInPrompt() && !signedIn) router.push("/sign-in");
  }, [ready, signedIn, takeSignInPrompt]);

  return null;
}
