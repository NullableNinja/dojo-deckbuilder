// Saved fighter teams for the team formats (Tag Team, Boss Blitz), remembered on this device.
// Pure list helpers plus guarded storage; a team is always three distinct Character ids.

export type SavedTeam = { id: string; name: string; fighters: string[] };

export const SAVED_TEAMS_KEY = "ddb-saved-teams";
export const MAX_SAVED_TEAMS = 12;

const isTeam = (value: unknown): value is SavedTeam => {
  const team = value as SavedTeam;
  return Boolean(team) && typeof team.id === "string" && typeof team.name === "string" && Array.isArray(team.fighters)
    && team.fighters.length === 3 && new Set(team.fighters).size === 3 && team.fighters.every((id) => typeof id === "string" && id.length > 0);
};

/** Keep only well-formed teams, newest first, at most MAX_SAVED_TEAMS. */
export function sanitizeSavedTeams(value: unknown): SavedTeam[] {
  return Array.isArray(value) ? value.filter(isTeam).slice(0, MAX_SAVED_TEAMS) : [];
}

/** Save a team (the same three fighters in the same order replace their earlier save). */
export function addSavedTeam(list: SavedTeam[], fighters: string[], name: string, id = `team-${Date.now().toString(36)}`): SavedTeam[] {
  if (fighters.length !== 3 || new Set(fighters).size !== 3) return list;
  const key = fighters.join("|");
  const label = name.trim().slice(0, 40) || "Unnamed team";
  return [{ id, name: label, fighters: [...fighters] }, ...list.filter((team) => team.fighters.join("|") !== key)].slice(0, MAX_SAVED_TEAMS);
}

export function removeSavedTeam(list: SavedTeam[], id: string): SavedTeam[] {
  return list.filter((team) => team.id !== id);
}

export function loadSavedTeams(): SavedTeam[] {
  try { return sanitizeSavedTeams(JSON.parse(window.localStorage.getItem(SAVED_TEAMS_KEY) ?? "[]")); } catch { return []; }
}

export function storeSavedTeams(list: SavedTeam[]) {
  try { window.localStorage.setItem(SAVED_TEAMS_KEY, JSON.stringify(list)); } catch { /* storage blocked: teams last for this visit */ }
}
