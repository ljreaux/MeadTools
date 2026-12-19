import { createHash, randomBytes } from "node:crypto";

/** How long an emailed deletion link works. */
export const DELETION_LINK_TTL_MS = 30 * 60 * 1000;
/** The shortest gap between two links for the same account. */
export const DELETION_LINK_COOLDOWN_MS = 60 * 1000;

export function sha256Hex(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

/** A new link token and the hash stored in its place. */
export function createDeletionToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: sha256Hex(token) };
}

/** Ties a link to the password at sending time; a change invalidates it. */
export function passwordFingerprint(passwordHash: string | null | undefined) {
  return passwordHash ? sha256Hex(passwordHash) : null;
}

type StoredRequest = {
  expires_at: Date;
  used_at: Date | null;
  password_fingerprint: string | null;
};

type AccountState = {
  active: boolean;
  deleted_at: Date | null;
  password: string | null;
};

/** Why a link can't be used, or null when it can. */
export function deletionLinkProblem(request: StoredRequest | null, user: AccountState | null, now = new Date()) {
  if (!request || !user) return "invalid" as const;
  if (request.used_at) return "used" as const;
  if (request.expires_at.getTime() <= now.getTime()) return "expired" as const;
  if (!user.active || user.deleted_at) return "invalid" as const;
  if (request.password_fingerprint !== passwordFingerprint(user.password)) return "invalid" as const;
  return null;
}

/** The address a deleted account's row keeps, freeing the real one. */
export function deletedAccountEmail(userId: number) {
  return `deleted-${userId}@deleted.invalid`;
}

/** Admins (and account 1) must be demoted before they can delete themselves. */
export function isProtectedAccount(user: { id: number; role: string | null }) {
  return user.id === 1 || user.role === "admin";
}
