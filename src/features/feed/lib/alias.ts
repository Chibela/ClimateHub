/**
 * Alias rules. Keep in sync with the checks on public.aliases in
 * supabase/migrations/20261211000000_aliases_and_post_delete.sql.
 */
export const ALIAS_MIN = 2;
export const ALIAS_MAX = 30;

const RESERVED = new Set([
  "admin", "administrator", "moderator", "mod", "staff", "support",
  "climate hub", "climatehub", "you", "deleted",
]);

/** Trim and collapse inner spaces. */
export function normalizeAlias(input: string): string {
  return input.trim().replace(/\s+/g, " ");
}

/** An error message, or null when the alias is fine. */
export function validateAlias(alias: string): string | null {
  if (alias.length < ALIAS_MIN) return `Use at least ${ALIAS_MIN} characters.`;
  if (alias.length > ALIAS_MAX) return `Use at most ${ALIAS_MAX} characters.`;
  if (!/^[\p{L}\p{N}_ .'-]+$/u.test(alias)) return "Use letters, numbers, spaces and . _ ' - only.";
  const lower = alias.toLowerCase();
  if (lower.startsWith("anonymous")) return "Aliases can't start with “Anonymous”.";
  if (RESERVED.has(lower)) return "That name is reserved. Try another.";
  return null;
}

/** Thrown when someone else already uses the alias. */
export class AliasTakenError extends Error {
  constructor() {
    super("That alias is already taken. Try another.");
    this.name = "AliasTakenError";
  }
}

export const BIO_MAX = 160;
