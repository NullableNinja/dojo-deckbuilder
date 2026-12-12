// Who the player is on this device: a screen name, where it came from, and the seed behind the generated name and the
// four-digit number (docs/accounts-plan.md, "Agent names"). Framework-free, so Node tests it; app/platform/user-preferences.ts
// stores it in the profile record.
//
//   - A new profile is dealt a generated name ("Laminated Tiger") from its own seed, and keeps it: the name is stored,
//     so a later change to the word lists never renames anyone.
//   - A player who typed their own name before names were generated keeps it as their custom name; one still on the
//     old default ("Paper-Fu Agent") gets a generated name.
//   - The number comes from the seed, so "Roll a new name" deals a new name and a new number together.
//   - None of this is an account key. With an account, the key is the sign-in's user id (a UUID): see the profile
//     table in docs/supabase-setup.md.
import { agentNameFor, discriminatorFor, formatHandle, isAgentSeed } from "./agent-name.ts";
import { stripInvisible, validateScreenName, type ScreenNameCheck } from "./screen-name.ts";

type NameSource = "generated" | "custom";
export type AgentIdentity = { displayName: string; nameSource: NameSource; agentSeed: number };

/** The single name every profile shared before names were generated, and the stand-ins pages used for an empty one. */
const OLD_DEFAULT_NAMES = new Set(["", "paper-fu agent", "paper fu agent", "dojo agent", "field agent"]);
/** Names typed before the screen-name rules keep the old limit. */
const OLD_NAME_LIMIT = 36;

export const generatedIdentity = (seed: number): AgentIdentity => ({ displayName: agentNameFor(seed).name, nameSource: "generated", agentSeed: seed });

/** "Laminated Tiger #4821" (a custom name keeps the number its seed deals). */
export const handleOf = (identity: AgentIdentity) => formatHandle({ name: identity.displayName, discriminator: discriminatorFor(identity.agentSeed) });

const isNameSource = (value: unknown): value is NameSource => value === "generated" || value === "custom";
const storedName = (value: unknown) => (typeof value === "string" ? [...stripInvisible(value)].slice(0, OLD_NAME_LIMIT).join("") : "");

/** True when a stored profile already carries a complete identity (nothing to fill in). */
export const hasStoredIdentity = (saved: Record<string, unknown>) => isAgentSeed(saved.agentSeed) && isNameSource(saved.nameSource) && storedName(saved.displayName) !== "";

/**
 * The identity a stored profile record describes. `newSeed` is used only when the record has no seed yet (a new
 * profile, or one saved before names were generated).
 */
export function identityFromRecord(saved: Record<string, unknown>, newSeed: number): AgentIdentity {
  const seed = isAgentSeed(saved.agentSeed) ? saved.agentSeed : newSeed;
  const name = storedName(saved.displayName);
  const source: NameSource = isNameSource(saved.nameSource) ? saved.nameSource : OLD_DEFAULT_NAMES.has(name.toLowerCase()) ? "generated" : "custom";
  if (source === "custom" && name) return { displayName: name, nameSource: "custom", agentSeed: seed };
  // A generated name stays as dealt, unless it went missing or its words have since been withdrawn.
  if (source === "generated" && isAgentSeed(saved.agentSeed) && validateScreenName(name).ok) return { displayName: name, nameSource: "generated", agentSeed: seed };
  return generatedIdentity(seed);
}

/** The identity after the player files their own name, or the check that refused it. */
export function renamedIdentity(identity: AgentIdentity, typed: string): { identity: AgentIdentity; check: ScreenNameCheck } {
  const check = validateScreenName(typed);
  return { identity: check.ok ? { ...identity, displayName: check.name, nameSource: "custom" } : identity, check };
}
