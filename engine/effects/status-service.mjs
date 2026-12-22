// The ten Second Printing statuses (combat v3), as a small deterministic service over plain data.
//
// The rules come from content/editions/second-printing/source/authoring-contract.json, copied into the edition pack as
// content/editions/second-printing/statuses.json (caps, aliases, rules text). Caps are data; what each status does
// is written once here. The ledger is plain JSON so saves, replays and clones carry it unchanged.
//
// Time, as the contract words it:
//   - Honor: Ink Blot and Scorch tick (direct status damage: it bypasses Armor, Guard and Barrier).
//   - "Expires at the affected controller's next-turn Hide": a token stamped when applied expires at the Hide of the
//     first of its controller's turns that starts after it was applied, or the turn in progress if it was applied
//     before that turn's Initiate. Turns are counted per seat at Initiate.
//   - Laminate cannot be reapplied until the Honor after it was removed.
// The service never reads a card's name or ID, and it never rolls dice.

export const STATUS_NAMES = /* @__PURE__ */ Object.freeze(["Ink Blot", "Scorch", "Laminate", "Stapled", "Denied", "Paper Cut", "Wet Floor", "Barrier", "Rush Order", "Crumpled"]);
const TICKING = new Set(["Ink Blot", "Scorch"]);
const SCORCH_TICKS = 2;
const ZONES = ["High", "Mid", "Low"];

/** Caps and aliases from the edition's statuses.json ({ statuses: { name: { cap, alias?, renamedFrom? } } }). */
export function statusRules(json) {
  const caps = {}, aliases = {};
  for (const name of STATUS_NAMES) {
    const entry = json?.statuses?.[name];
    if (!entry || !Number.isInteger(entry.cap) || entry.cap < 1) throw new Error(`statuses.json: missing cap for ${name}`);
    caps[name] = entry.cap;
    for (const alias of [entry.alias, entry.renamedFrom].filter(Boolean)) aliases[key(alias)] = name;
  }
  for (const removed of json?.removed ?? []) aliases[key(removed)] = null;
  return Object.freeze({ caps: Object.freeze(caps), aliases: Object.freeze(aliases) });
}

const key = (value) => String(value).replace(/[\s_-]/g, "").toLowerCase();

/** The canonical name of a status ("Haste" is Rush Order, "Dog-Eared" is Crumpled). Throws on unknown or removed ones. */
export function statusName(rules, value) {
  const k = key(value);
  if (Object.hasOwn(rules.aliases, k)) {
    if (rules.aliases[k] === null) throw new RangeError(`Removed status: ${value}`);
    return rules.aliases[k];
  }
  const name = STATUS_NAMES.find((entry) => key(entry) === k);
  if (!name) throw new RangeError(`Unknown status: ${value}`);
  return name;
}

export function createStatusLedger(seats) {
  return { honor: 0, seats: Array.from({ length: seats }, () => ({ turns: 0, inTurn: false, laminateLockedUntilHonor: 0, tokens: {} })) };
}

export const stacksOf = (ledger, seat, name) => ledger.seats[seat]?.tokens[name]?.stacks ?? 0;
export const tokenOf = (ledger, seat, name) => ledger.seats[seat]?.tokens[name] ?? null;
export const statusesOf = (ledger, seat) => Object.entries(ledger.seats[seat]?.tokens ?? {}).map(([name, token]) => ({ name, ...token }));

/**
 * The turn whose Hide a token applied now expires at: the controller's next turn. During their own turn N that is
 * turn N + 1; between their turns (turn N done) it is the coming turn, also N + 1.
 */
const expiryTurn = (state) => state.turns + 1;

/**
 * Apply stacks (capped). Returns { applied, stacks, events }. Laminate respects its reapplication lock; Scorch removes
 * Laminate without the tear bonus and refreshes its two Honor ticks; Stapled records a zone; Rush Order queues one draw
 * only when it is newly applied.
 */
export function applyStatus(ledger, rules, seat, value, amount = 1, { zone = null } = {}) {
  const name = statusName(rules, value);
  if (!Number.isInteger(amount) || amount < 1) throw new RangeError("Status amount must be a positive integer");
  const state = ledger.seats[seat];
  const events = [];
  if (name === "Laminate" && ledger.honor < state.laminateLockedUntilHonor) return { applied: false, stacks: 0, events: [{ kind: "blocked", seat, status: name, reason: "reapplication-lock" }] };
  if (name === "Stapled" && !ZONES.includes(zone)) throw new RangeError("Stapled needs a recorded zone: High, Mid or Low");
  if (name === "Scorch" && state.tokens.Laminate) events.push(...removeStatus(ledger, rules, seat, "Laminate", "all", { reason: "scorched" }).events);
  const previous = state.tokens[name];
  const token = { stacks: Math.min(rules.caps[name], (previous?.stacks ?? 0) + amount) };
  if (!TICKING.has(name)) token.expiresAtTurn = expiryTurn(state);
  if (name === "Scorch") token.honorTicks = SCORCH_TICKS;
  if (name === "Stapled") token.zone = zone;
  if (name === "Rush Order") token.drawPending = previous ? Boolean(previous.drawPending) : true;
  state.tokens[name] = token;
  events.push({ kind: "applied", seat, status: name, stacks: token.stacks, added: token.stacks - (previous?.stacks ?? 0), ...(name === "Stapled" ? { zone } : {}) });
  return { applied: true, stacks: token.stacks, events };
}

/**
 * Remove stacks ("all" or a number). Explicit removal never pays Laminate's tear bonus; removing Laminate starts its
 * reapplication lock; removing Rush Order cancels its unused draw. Returns { removed, events }.
 */
export function removeStatus(ledger, rules, seat, value, amount = "all", { reason = "removed" } = {}) {
  const name = statusName(rules, value);
  const state = ledger.seats[seat];
  const token = state?.tokens[name];
  if (!token) return { removed: 0, events: [] };
  if (amount !== "all" && (!Number.isInteger(amount) || amount < 1)) throw new RangeError("Invalid status removal amount");
  const removed = amount === "all" ? token.stacks : Math.min(amount, token.stacks);
  token.stacks -= removed;
  if (token.stacks <= 0) {
    delete state.tokens[name];
    if (name === "Laminate") state.laminateLockedUntilHonor = ledger.honor + 1;
  }
  return { removed, events: [{ kind: "removed", seat, status: name, removed, left: Math.max(0, token.stacks), reason }] };
}

// ---------- Stats ----------

/** Speed change from statuses: Rush Order +2, Wet Floor −2, Laminate −2. The caller floors Speed at 0. */
export function speedDelta(ledger, seat) {
  return (stacksOf(ledger, seat, "Rush Order") ? 2 : 0) - (stacksOf(ledger, seat, "Wet Floor") ? 2 : 0) - (stacksOf(ledger, seat, "Laminate") ? 2 : 0);
}

/** Character DEF change: Wet Floor −1 (never Armor or Guard). The caller floors Character DEF at 0. */
export const characterDefenseDelta = (ledger, seat) => (stacksOf(ledger, seat, "Wet Floor") ? -1 : 0);

// ---------- Time ----------

/** Honor: every seat's Ink Blot and Scorch tick. Returns the direct HP losses for the host to apply, and events. */
export function honorTick(ledger, rules) {
  ledger.honor += 1;
  const losses = [], events = [];
  ledger.seats.forEach((state, seat) => {
    const ink = state.tokens["Ink Blot"];
    if (ink) { losses.push({ seat, status: "Ink Blot", amount: ink.stacks }); events.push(...removeStatus(ledger, rules, seat, "Ink Blot", 1, { reason: "faded" }).events); }
    const scorch = state.tokens.Scorch;
    if (scorch) {
      losses.push({ seat, status: "Scorch", amount: scorch.stacks });
      scorch.honorTicks -= 1;
      if (scorch.honorTicks <= 0) events.push(...removeStatus(ledger, rules, seat, "Scorch", "all", { reason: "burned out" }).events);
    }
  });
  return { losses, events };
}

/** A seat's turn begins (Initiate): counts the turn and pays Rush Order's extra draw once. Returns { extraDraws }. */
export function beginTurn(ledger, seat) {
  const state = ledger.seats[seat];
  state.turns += 1; state.inTurn = true;
  const rush = state.tokens["Rush Order"];
  const extraDraws = rush?.drawPending ? 1 : 0;
  if (rush) rush.drawPending = false;
  return { extraDraws };
}

/** A seat's Hide: tokens stamped for this turn (or earlier) expire. Returns events. */
export function hideExpiry(ledger, rules, seat) {
  const state = ledger.seats[seat];
  const events = [];
  for (const [name, token] of Object.entries(state.tokens)) {
    if (token.expiresAtTurn !== undefined && token.expiresAtTurn <= state.turns) events.push(...removeStatus(ledger, rules, seat, name, "all", { reason: "expired" }).events);
  }
  state.inTurn = false;
  return events;
}

// ---------- Combat ----------

/**
 * An Attack card is played (including a normal Reversal; never a repeated strike): Paper Cut costs HP and fades by 1,
 * and Laminate takes 2 from this Attack's first strike and is consumed (explicitly, so no tear). Returns
 * { powerPenalty, hpLoss, events }.
 */
export function attackPlayed(ledger, rules, seat) {
  const events = [];
  const cuts = stacksOf(ledger, seat, "Paper Cut");
  if (cuts) events.push(...removeStatus(ledger, rules, seat, "Paper Cut", 1, { reason: "cut" }).events);
  const laminated = stacksOf(ledger, seat, "Laminate") > 0;
  if (laminated) events.push(...removeStatus(ledger, rules, seat, "Laminate", "all", { reason: "spent on declaration" }).events);
  return { powerPenalty: laminated ? 2 : 0, hpLoss: cuts, events };
}

/**
 * One strike's damage against a seat, after Attack minus Block: Crumpled adds +1 per stack and Laminate's tear +1 to a
 * positive amount, then the strike cap, then up to `reduction` is taken off (a Boss Guard), then Barrier absorbs 1 per
 * stack. An actual Hit consumes Crumpled and tears Laminate. Returns { damage, absorbed, bonus, reduced, events }.
 */
export function strikeDamage(ledger, rules, seat, base, cap = Infinity, reduction = 0) {
  const events = [];
  if (!(base > 0)) return { damage: 0, absorbed: 0, bonus: 0, reduced: 0, events };
  const crumpled = stacksOf(ledger, seat, "Crumpled");
  const tear = stacksOf(ledger, seat, "Laminate") ? 1 : 0;
  const capped = Math.min(base + crumpled + tear, cap);
  // A reduction "after strike bonuses and caps, before Barrier" (a Boss Guard's budget), never below 0.
  const reduced = Math.min(capped, Math.max(0, reduction));
  const absorbed = Math.min(capped - reduced, stacksOf(ledger, seat, "Barrier"));
  if (absorbed) events.push(...removeStatus(ledger, rules, seat, "Barrier", absorbed, { reason: "absorbed" }).events);
  const damage = capped - reduced - absorbed;
  if (damage > 0) {
    if (crumpled) events.push(...removeStatus(ledger, rules, seat, "Crumpled", "all", { reason: "flattened" }).events);
    if (tear) {
      // A tear is not an explicit removal, but it still starts the reapplication lock.
      events.push(...removeStatus(ledger, rules, seat, "Laminate", "all", { reason: "torn" }).events);
    }
  }
  return { damage, absorbed, bonus: Math.max(0, capped - base), reduced, events };
}

/** Denied: the next positive own-turn printed Focus gain loses 1 (floor 0) and consumes it. Returns { reduction, events }. */
export function printedFocusGain(ledger, rules, seat, printed, ownTurn) {
  if (!ownTurn || !(printed > 0) || !stacksOf(ledger, seat, "Denied")) return { reduction: 0, events: [] };
  return { reduction: 1, events: removeStatus(ledger, rules, seat, "Denied", "all", { reason: "denied" }).events };
}

/** Stapled's recorded zone, or null. */
export const stapledZone = (ledger, seat) => tokenOf(ledger, seat, "Stapled")?.zone ?? null;
