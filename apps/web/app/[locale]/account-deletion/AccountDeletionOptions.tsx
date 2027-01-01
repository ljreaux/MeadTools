"use client";

import { useSyncExternalStore, type ReactNode } from "react";

import { DeleteAccountSection } from "@/components/account/DeleteAccountSection";
import { useAuthToken } from "@/hooks/auth/useAuthToken";

const subscribe = () => () => {};

/**
 * Signed-in people delete their account here directly (#669); signed-out
 * people get the request form, which works without the app. The server
 * can't see the browser's stored token, so the signed-out view renders until
 * hydration finishes.
 */
export function AccountDeletionOptions({ signedOut }: { signedOut: ReactNode }) {
  const token = useAuthToken();
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return hydrated && token ? <DeleteAccountSection /> : <>{signedOut}</>;
}
