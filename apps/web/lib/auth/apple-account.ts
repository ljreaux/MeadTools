import type { AppleTokenProfile } from "./apple-token";

type AppleAccountUser = { id: number; email: string; role: string | null };

export type AppleAccountStore<User extends AppleAccountUser> = {
  /** The account already linked to this Apple id. */
  findByAppleSub(sub: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  /** The Apple id linked to an account, if any. */
  findAppleSubForUser(userId: number): Promise<string | null>;
  /** Creates the account and its Apple link together. */
  createWithApple(data: { email: string; role: string; show_google_avatar: boolean }, sub: string): Promise<User>;
  link(userId: number, sub: string): Promise<void>;
};

export type AppleAccountResult<User> =
  | { kind: "signed-in"; user: User; created: boolean }
  /** No account; the app may ask and retry with createAccount. */
  | { kind: "not-found"; email: string }
  /** No linked account and Apple shared no address to match or create. */
  | { kind: "no-email" }
  /** The matching account is already linked to a different Apple ID. */
  | { kind: "linked-elsewhere" };

/**
 * The account for a verified Apple identity. The Apple id is matched first,
 * so sign-in keeps working after the person changes their email. Otherwise
 * an account with the same verified address (a private relay address only
 * matches an account that already uses it) is linked and signed in. A missing
 * account is created only when the person agreed in the app.
 */
export async function findOrCreateAppleUser<User extends AppleAccountUser>(
  profile: AppleTokenProfile,
  createAccount: boolean,
  store: AppleAccountStore<User>
): Promise<AppleAccountResult<User>> {
  const linked = await store.findByAppleSub(profile.sub);
  if (linked) return { kind: "signed-in", user: linked, created: false };
  if (!profile.email) return { kind: "no-email" };

  const byEmail = await store.findByEmail(profile.email);
  if (byEmail) return linkExisting(byEmail, profile.sub, store);
  if (!createAccount) return { kind: "not-found", email: profile.email };

  try {
    const user = await store.createWithApple(
      { email: profile.email, role: "user", show_google_avatar: false },
      profile.sub
    );
    return { kind: "signed-in", user, created: true };
  } catch (error) {
    // A second request for the same Apple id or address may have won.
    const raced = (await store.findByAppleSub(profile.sub)) ?? (await store.findByEmail(profile.email));
    if (raced) return linkExisting(raced, profile.sub, store);
    throw error;
  }
}

async function linkExisting<User extends AppleAccountUser>(
  user: User,
  sub: string,
  store: AppleAccountStore<User>
): Promise<AppleAccountResult<User>> {
  const current = await store.findAppleSubForUser(user.id);
  if (current && current !== sub) return { kind: "linked-elsewhere" };
  if (!current) await store.link(user.id, sub);
  return { kind: "signed-in", user, created: false };
}
