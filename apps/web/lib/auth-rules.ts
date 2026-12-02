/**
 * HISAB360 is a single-owner application. Registration is open only while
 * no user account exists yet (bootstrap); as soon as the owner account has
 * been created, sign-up closes permanently. This pure decision function is
 * used by the Better Auth sign-up hook and by GET /api/auth/bootstrap, and
 * is unit-tested without a database.
 */
export function canRegister(existingUserCount: number): boolean {
  return Number.isSafeInteger(existingUserCount) && existingUserCount === 0
}

export const REGISTRATION_CLOSED_MESSAGE =
  "Registration is closed. HISAB360 has a single owner account; please sign in with the existing account."
