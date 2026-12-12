// What the sign-in service says about the signed-in player, beyond the id: their sign-in photo and their entitlements.
// Framework-free, so Node tests it. Kept in the private session record only (never a save file, the mirror or the
// cloud save), and cosmetic only: nothing here opens a mode, pays a reward or changes a rule.
//
//   Sign-in photo  Google and Discord put a picture URL in the user's metadata. The player can edit their own
//                  metadata, so a URL is only kept when it is https on a known image host; it is drawn with
//                  referrerpolicy="no-referrer" and falls back to the built-in avatar if it fails (app/platform/agent-avatar.tsx).
//   Entitlements   Set on the account's app_metadata ("paper_fu_entitlements"), which only SQL or the service role
//                  can write; a player cannot grant themselves one (docs/supabase-setup.md, "Founder"). Only names this
//                  build knows are kept. Never checked by name, id or e-mail in code.

/** Entitlements this build knows. Anything else in app_metadata is ignored. */
export const KNOWN_ENTITLEMENTS = ["founder"] as const;
export type Entitlement = (typeof KNOWN_ENTITLEMENTS)[number];
/** The app_metadata field (not a storage key) that lists the account's entitlements. */
export const ENTITLEMENT_FIELD = "paper_fu_entitlements";

/** Image hosts a sign-in photo may come from (Google's profile photos, Discord's avatars). The page's
 *  Content-Security-Policy allows exactly these for images (scripts/lib/app-shell.mjs PICTURE_HOSTS). */
export const PHOTO_HOSTS = ["lh3.googleusercontent.com", "lh4.googleusercontent.com", "lh5.googleusercontent.com", "lh6.googleusercontent.com", "cdn.discordapp.com"] as const;
const PHOTO_MAX_LENGTH = 512;

/** A sign-in photo URL this site will draw, or null: https, a known image host, no credentials, a sane length. */
export function safePhotoUrl(value: unknown): string | null {
  if (typeof value !== "string" || value.length > PHOTO_MAX_LENGTH) return null;
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  return (PHOTO_HOSTS as readonly string[]).includes(url.hostname) ? url.href : null;
}

/** The sign-in photo from a user object's metadata (Google: picture or avatar_url; Discord: avatar_url). */
export function photoFromUser(user: { user_metadata?: Record<string, unknown> } | undefined): string | null {
  const meta = user?.user_metadata ?? {};
  return safePhotoUrl(meta.avatar_url) ?? safePhotoUrl(meta.picture);
}

/** The entitlements on a user object's app_metadata, limited to the ones this build knows. */
export function entitlementsFromUser(user: { app_metadata?: Record<string, unknown> } | undefined): Entitlement[] {
  const listed = user?.app_metadata?.[ENTITLEMENT_FIELD];
  if (!Array.isArray(listed)) return [];
  return KNOWN_ENTITLEMENTS.filter((name) => listed.includes(name));
}

// The entitlements of the account signed in on this device: set by app/platform/cloud-runtime.ts from the session.
let held: readonly Entitlement[] = [];
const listeners = new Set<() => void>();
export const entitlements = {
  get: () => held,
  set(next: readonly Entitlement[]) {
    const clean = KNOWN_ENTITLEMENTS.filter((name) => next.includes(name));
    if (clean.join() === held.join()) return;
    held = clean;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
};
export const hasEntitlement = (name: string) => held.includes(name as Entitlement);
