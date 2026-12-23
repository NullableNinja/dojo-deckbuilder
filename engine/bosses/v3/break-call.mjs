/**
 * The coach's call between Boss Blitz stages (docs/decisions/bosses-v3-coaching.md; content/bosses/v3/roster.json
 * betweenStages). When a Boss falls before the last stage, every living fighter heals the stage heal ("Team break").
 * If the encounter carries `stagePatch` and a fighter was knocked out earlier in this run, the player instead chooses:
 *   Team break   everyone in play heals the stage heal, as without a patch;
 *   Patch up X   the knocked-out fighter X comes back at `stagePatch.hp`, and everyone else heals `stagePatch.othersHeal`.
 * The coach recommends the call that leaves the team more effective HP, counting each fighter in play as
 * `stagePatch.bodyWorth` HP more than its HP (a fighter in play is another turn of answers). Auto takes the
 * recommendation; by hand the player picks. It reads HP only: never a fighter's or a Boss's name or ID.
 */

/** The kind of the pending choice the call is offered as. */
export const BREAK_CALL = "boss-break-call";
const TEAM_BREAK = "team-break";
const PATCH_PREFIX = "patch:";

const fill = (template, values) => String(template).replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ""));

/** The fighters of `player` in play (the active one and the bench, never a K.O.'d one), as { index, hp, maxHp, set }. */
function inPlay(player) {
  const roster = player.roster ?? [];
  const active = { index: player.activeIndex ?? 0, hp: player.hp, maxHp: player.maxHp, fighter: roster[player.activeIndex], set: (hp) => { player.hp = hp; } };
  const bench = roster.map((fighter, index) => ({ index, hp: fighter.hp, maxHp: fighter.maxHp, fighter, set: (hp) => { fighter.hp = hp; } }))
    .filter((entry) => entry.index !== active.index && !entry.fighter.knockedOut);
  return [active, ...bench];
}

/** The bench fighters of `player` knocked out in this run, as roster indices. */
const knockedOut = (player) => (player.roster ?? []).map((fighter, index) => (index !== player.activeIndex && fighter.knockedOut ? index : -1)).filter((index) => index >= 0);

const fighterId = (player, entry) => entry.fighter?.character?.catalogId ?? player.character?.catalogId ?? null;
const fighterName = (player, index) => player.roster?.[index]?.character?.name ?? "your fighter";

/** Heals every fighter of `player` in play by `amount`, up to max HP; returns what it healed, for the event. */
export function healInPlay(player, amount) {
  return inPlay(player).map((entry) => {
    const after = Math.min(entry.maxHp, entry.hp + amount);
    entry.set(after);
    return { player: player.id, fighter: fighterId(player, entry), before: entry.hp, after };
  });
}

/** The team's effective HP after healing `amount`, plus `extra` (a patched fighter's HP and its body). */
function effectiveHp(player, amount, bodyWorth, extra = 0) {
  return inPlay(player).reduce((sum, entry) => sum + Math.min(entry.maxHp, entry.hp + amount) + bodyWorth, extra);
}

/**
 * The call to offer `player` at this stage break, as a pending choice, or null when there is no call to make (no
 * patch on the encounter, or nobody knocked out). Each option says what it does; the recommended one carries `why`.
 */
export function breakCallChoice(player, { heal, patch }) {
  const down = knockedOut(player);
  if (!patch || !down.length) return null;
  const teamBreak = effectiveHp(player, heal, patch.bodyWorth);
  // The patched fighter comes back at patch.hp, never past its own max HP: count it as the resolve will set it.
  const patched = effectiveHp(player, patch.othersHeal, patch.bodyWorth, Math.min(patch.hp, player.roster[down[0]].maxHp) + patch.bodyWorth);
  const recommended = patched > teamBreak ? `${PATCH_PREFIX}${down[0]}` : TEAM_BREAK;
  const options = [
    { id: TEAM_BREAK, label: fill(patch.teamBreakLabel, { heal }) },
    ...down.map((index) => ({ id: `${PATCH_PREFIX}${index}`, label: fill(patch.patchLabel, { name: fighterName(player, index), hp: patch.hp, others: patch.othersHeal }) })),
  ].map((option) => (option.id === recommended ? { ...option, recommended: true, why: fill(recommended === TEAM_BREAK ? patch.teamBreakWhy : patch.patchWhy, { name: fighterName(player, down[0]) }) } : option));
  return { kind: BREAK_CALL, playerId: player.id, prompt: patch.prompt, options, recommended };
}

/** Applies the chosen call to `player`; returns the event to emit, or null for an option the choice did not offer. */
export function resolveBreakCall(player, pending, selected, { heal, patch }) {
  if (!pending.options.some((option) => option.id === selected)) return null;
  if (selected === TEAM_BREAK) return { type: "boss-stage-heal", amount: heal, healed: healInPlay(player, heal), call: TEAM_BREAK };
  const index = Number(selected.slice(PATCH_PREFIX.length));
  const fighter = player.roster?.[index];
  if (!fighter?.knockedOut) return null;
  const healed = healInPlay(player, patch.othersHeal);
  fighter.knockedOut = false;
  fighter.hp = Math.min(fighter.maxHp, patch.hp);
  return { type: "boss-stage-patch", player: player.id, fighter: fighter.character?.catalogId ?? null, name: fighter.character?.name ?? null, hp: fighter.hp, othersHeal: patch.othersHeal, healed, recommended: pending.recommended === selected };
}
