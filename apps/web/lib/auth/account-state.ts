/** False for deleted (#669) and deactivated accounts. */
export function isUsableAccount(user: { active: boolean; deleted_at?: Date | null }) {
  return user.active && !user.deleted_at;
}
