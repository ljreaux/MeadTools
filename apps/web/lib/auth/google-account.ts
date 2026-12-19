import type { GoogleTokenProfile } from "./google-token";

type GoogleAccountUser = { id: number; email: string; role: string | null };

export type GoogleAccountStore<User extends GoogleAccountUser> = {
  findByEmail(email: string): Promise<User | null>;
  create(data: {
    email: string;
    google_id?: string;
    google_avatar_url?: string;
    role: string;
    show_google_avatar: boolean;
  }): Promise<User>;
};

/**
 * The account for a verified Google identity. A missing account is created
 * only when the caller asked for one (the person agreed in the app), as the
 * web's Google sign-in does: with the Google account id and picture, and the
 * picture hidden until the person chooses to show it.
 */
export async function findOrCreateGoogleUser<User extends GoogleAccountUser>(
  profile: GoogleTokenProfile,
  createAccount: boolean,
  store: GoogleAccountStore<User>
): Promise<{ user: User; created: boolean } | null> {
  const existing = await store.findByEmail(profile.email);
  if (existing) return { user: existing, created: false };
  if (!createAccount) return null;

  try {
    const user = await store.create({
      email: profile.email,
      google_id: profile.googleId,
      google_avatar_url: profile.picture,
      role: "user",
      show_google_avatar: false
    });
    return { user, created: true };
  } catch (error) {
    // A second request for the same address may have created it first.
    const raced = await store.findByEmail(profile.email);
    if (raced) return { user: raced, created: false };
    throw error;
  }
}
