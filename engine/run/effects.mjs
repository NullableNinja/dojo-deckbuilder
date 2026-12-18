// The run effects: what an incident, a merchant's offer, an Infirmary choice or a prize does to a run kit, in Story
// v2's `{ kind, ... }` form, without the board. An effect never names a card, fighter or event: cards are dealt by
// rule ("from": "market" | "random" | "starter" | "added") from pools the caller passes in for the run's printing.
//
// Lifecycle: `dealRunEffects` fills in the cards (seeded), `settleGamble` rolls a gamble into one plain list (numbers
// summed), and `applyRunEffects` files a plain list into the kit. `describeEffects` puts any stage into words.

/** Effect kinds whose `amount` is a number added to the kit. */
export const NUMERIC_KINDS = /* @__PURE__ */ Object.freeze(["hp", "maxHp", "focus", "spare", "rerolls", "cash"]);
/** Effect kinds that deal a card by rule, and the rule each one takes. */
const CARD_KINDS = /* @__PURE__ */ Object.freeze({ card: "market", equipment: "random", shred: "starter", copy: "added" });
/** Effect kinds that change the next bout (or the next floor boss) through seat fields. */
const EDGE_KINDS = /* @__PURE__ */ Object.freeze({ "bout.next": "next", "bout.boss": "boss" });
/** The seat fields a twist, a Case, a Notice or an edge may change: valid on both printings (engine/positions.mjs). */
const SEAT_FIELDS = /* @__PURE__ */ Object.freeze(["hp", "focus", "equipment"]);
/**
 * `removeCurse`: lifts what is held against you on the waiting edges (the next bout's and the next floor boss's): an
 * opponent's gains and your own losses go, what helps you stays. It takes no fields.
 */
const REMOVE_CURSE = "removeCurse";
/** Every effect kind the run engine knows. */
export const EFFECT_KINDS = /* @__PURE__ */ Object.freeze([...NUMERIC_KINDS, ...Object.keys(CARD_KINDS), "flag.set", "flag.clear", ...Object.keys(EDGE_KINDS), REMOVE_CURSE, "gamble"]);

/** The kit never drops below these: an incident can hurt but never knocks you out (engine/ladder/kit.mjs applyEffects). */
const KIT_FLOORS = /* @__PURE__ */ Object.freeze({ hp: 1, maxHp: 10 });

// ---------- Validation ----------

function seatErrors(seat, path) {
  if (seat === undefined) return [];
  if (!seat || typeof seat !== "object") return [`${path}: a seat change must be an object`];
  return Object.entries(seat).flatMap(([key, value]) => {
    if (!SEAT_FIELDS.includes(key)) return [`${path}.${key}: not a seat field (${SEAT_FIELDS.join(", ")})`];
    return Number.isFinite(value) ? [] : [`${path}.${key}: must be a number`];
  });
}

/** Errors in a seat-only twist (`{ you?, them? }`): only seat fields, numbers only. */
export const twistErrors = (twist, path = "twist") => [...seatErrors(twist?.you, `${path}.you`), ...seatErrors(twist?.them, `${path}.them`)];

function effectErrors(effect, path) {
  if (!effect || typeof effect !== "object") return [`${path}: an effect must be an object`];
  const { kind } = effect;
  if (!EFFECT_KINDS.includes(kind)) return [`${path}: unknown effect kind "${kind}"`];
  if (NUMERIC_KINDS.includes(kind)) return Number.isFinite(effect.amount) ? [] : [`${path}: ${kind} needs a numeric amount`];
  if (CARD_KINDS[kind]) return effect.from === CARD_KINDS[kind] ? [] : [`${path}: ${kind} deals from "${CARD_KINDS[kind]}"`];
  if (kind === "flag.set" || kind === "flag.clear") return typeof effect.flag === "string" && effect.flag ? [] : [`${path}: ${kind} needs a flag`];
  if (EDGE_KINDS[kind]) return twistErrors(effect, path);
  if (kind === REMOVE_CURSE) return [];
  const chance = effect.chance;
  return [
    ...(Number.isFinite(chance) && chance >= 0 && chance <= 1 ? [] : [`${path}: gamble needs a chance between 0 and 1`]),
    ...validateEffects(effect.win, `${path}.win`),
    ...validateEffects(effect.lose, `${path}.lose`),
  ];
}

/** Every problem in an effect list, with its path; an empty list is valid. */
export function validateEffects(effects, path = "effects") {
  if (effects === undefined) return [];
  if (!Array.isArray(effects)) return [`${path}: effects must be a list`];
  return effects.flatMap((effect, index) => effectErrors(effect, `${path}[${index}]`));
}

// ---------- Words ----------

const signed = (value) => (value > 0 ? `+${value}` : `−${Math.abs(value)}`);
const NUMERIC_WORDS = {
  hp: (n) => `${signed(n)} HP`,
  maxHp: (n) => `${signed(n)} Max HP`,
  focus: (n) => `${signed(n)} Focus at the start of each bout`,
  spare: (n) => `${signed(n)} Spare Uniform`,
  rerolls: (n) => `${signed(n)} reroll`,
  cash: (n) => `${signed(n)} Petty Cash`,
};
const CARD_WORDS = {
  card: (name) => (name ? `Add ${name} to your deck` : "Add a card from your printing's Market"),
  equipment: (name) => (name ? `Locker Key: ${name}` : "Locker Key: a piece of Equipment from your printing"),
  shred: (name) => (name ? `Shred one ${name}` : "Shred a starter card"),
  copy: (name) => (name ? `Add a copy of ${name}` : "Copy a card you added this run"),
};
const SEAT_WORDS = { hp: (n) => `${signed(n)} HP`, focus: (n) => `${signed(n)} Focus`, equipment: (n) => (n > 0 ? `${n} Equipment` : `${signed(n)} Equipment`) };

/** A seat-only change in words ("you +2 Focus, opponent −3 HP"), or "" when it changes nothing. */
function describeTwist(twist) {
  const seat = (label, change) => {
    const parts = Object.entries(change ?? {}).filter(([, value]) => value).map(([key, value]) => SEAT_WORDS[key](value));
    return parts.length ? `${label} ${parts.join(" and ")}` : "";
  };
  return [seat("you", twist?.you), seat("opponent", twist?.them)].filter(Boolean).join(", ");
}

const nameOf = (names, id) => (id === undefined ? undefined : typeof names === "function" ? names(id) : names?.get?.(id) ?? names?.[id] ?? id);

function describeOne(effect, names) {
  if (NUMERIC_KINDS.includes(effect.kind)) return effect.amount ? NUMERIC_WORDS[effect.kind](effect.amount) : "";
  if (CARD_KINDS[effect.kind]) return CARD_WORDS[effect.kind](nameOf(names, effect.cardId));
  if (effect.kind === "flag.set") return "Something to follow up on";
  if (effect.kind === "flag.clear") return "";
  if (EDGE_KINDS[effect.kind]) {
    const words = describeTwist(effect);
    return words ? `${effect.kind === "bout.boss" ? "Next floor boss" : "Next bout"}: ${words}` : "";
  }
  if (effect.kind === REMOVE_CURSE) return "Lift what the next bout holds against you";
  if (effect.kind === "gamble") return `${Math.round(effect.chance * 100)}% chance: ${describeEffects(effect.win, names)}. Otherwise: ${describeEffects(effect.lose, names)}`;
  throw new Error(`Unknown effect kind "${effect.kind}"`);
}

/** What an effect list does, in words. `names` maps a dealt card id to its printed name (a function, Map or object). */
export function describeEffects(effects, names) {
  const parts = (effects ?? []).map((effect) => describeOne(effect, names)).filter(Boolean);
  return parts.length ? parts.join(" · ") : "Nothing happens";
}

// ---------- Legacy form ----------

/**
 * Today's object form (`{ hp, card: "market", gamble: { chance, win, lose } }`, engine/ladder/kit.mjs Effects) as an effect
 * list. Also reads the design studies' `flag`, `unflag`, `edge` and `nextBout` keys.
 */
export function fromLegacyEffects(effects) {
  const out = [];
  for (const [key, value] of Object.entries(effects ?? {})) {
    if (NUMERIC_KINDS.includes(key)) out.push({ kind: key, amount: value });
    else if (CARD_KINDS[key]) out.push({ kind: key, from: CARD_KINDS[key] });
    else if (key === "flag") out.push({ kind: "flag.set", flag: value });
    else if (key === "unflag") out.push({ kind: "flag.clear", flag: value });
    else if (key === "gamble") out.push({ kind: "gamble", chance: value.chance, win: fromLegacyEffects(value.win), lose: fromLegacyEffects(value.lose) });
    else if (key === "nextBout") out.push(edgeEffect("bout.next", value.you, value.them));
    else if (key === "edge") out.push(edgeEffect(value.on === "boss" ? "bout.boss" : "bout.next", { focus: value.focus }, { hp: value.opponentHp, focus: value.opponentFocus }));
    else throw new Error(`fromLegacyEffects: unknown key "${key}"`);
  }
  return out;
}

const compactSeat = (seat) => {
  const kept = Object.fromEntries(Object.entries(seat ?? {}).filter(([key, value]) => SEAT_FIELDS.includes(key) && value));
  return Object.keys(kept).length ? kept : undefined;
};
function edgeEffect(kind, you, them) {
  const effect = { kind };
  if (compactSeat(you)) effect.you = compactSeat(you);
  if (compactSeat(them)) effect.them = compactSeat(them);
  return effect;
}

// ---------- Dealing, settling, applying ----------

/**
 * Deals the cards an effect list names (seeded). `pools` holds catalog ids for the run's printing: `market` (cards a
 * run may add), `equipment` (Locker Key cards) and `starter` (starter cards still shreddable). A copy is of a card the
 * kit added this run; with none added yet, it prints a fresh Market card. A shred with nothing left to shred deals none.
 */
export function dealRunEffects(kit, effects, rng, pools) {
  const fromRule = {
    card: () => rng.pick(pools.market ?? []),
    equipment: () => rng.pick(pools.equipment ?? []),
    shred: () => rng.pick(pools.starter ?? []),
    copy: () => ((kit.added ?? []).length ? rng.pick(kit.added) : rng.pick(pools.market ?? [])),
  };
  return (effects ?? []).map((effect) => {
    if (CARD_KINDS[effect.kind]) {
      const cardId = fromRule[effect.kind]();
      return cardId === undefined ? { ...effect } : { ...effect, cardId };
    }
    if (effect.kind === "gamble") return { ...effect, win: dealRunEffects(kit, effect.win, rng, pools), lose: dealRunEffects(kit, effect.lose, rng, pools) };
    return { ...effect };
  });
}

const addSeats = (a, b) => {
  const out = { ...(a ?? {}) };
  for (const [key, value] of Object.entries(b ?? {})) out[key] = (out[key] ?? 0) + value;
  return compactSeat(out);
};
/** Two seat-only twists added together. */
export function mergeTwists(a, b) {
  const out = {};
  const you = addSeats(a?.you, b?.you);
  const them = addSeats(a?.them, b?.them);
  if (you) out.you = you;
  if (them) out.them = them;
  return out;
}

/**
 * One plain list with every numeric kind summed into one effect (a cash stake and a cash prize net out), edges of the
 * same kind merged, and everything else kept in order. Numbers that sum to zero are dropped.
 */
export function sumEffects(effects) {
  const out = [];
  const numeric = new Map();
  const edgeAt = new Map();
  for (const effect of effects ?? []) {
    if (NUMERIC_KINDS.includes(effect.kind)) {
      if (!numeric.has(effect.kind)) { numeric.set(effect.kind, { kind: effect.kind, amount: 0 }); out.push(numeric.get(effect.kind)); }
      numeric.get(effect.kind).amount += effect.amount;
    } else if (EDGE_KINDS[effect.kind]) {
      // Replace the merged edge rather than assign into it: a seat that nets to zero must go, not keep its old value.
      if (!edgeAt.has(effect.kind)) { edgeAt.set(effect.kind, out.length); out.push({ kind: effect.kind }); }
      const at = edgeAt.get(effect.kind);
      out[at] = { kind: effect.kind, ...mergeTwists(out[at], effect) };
    } else out.push({ ...effect });
  }
  return out.filter((effect) => !NUMERIC_KINDS.includes(effect.kind) || effect.amount !== 0);
}

/**
 * Rolls a gamble: the list without its gamble(s), plus the outcome's effects, with every numeric kind summed (a cash
 * stake plus a cash prize, an HP cost plus an HP prize). Returns the plain effects and the words for what happened.
 */
export function settleGamble(effects, lucky, names) {
  const gambles = (effects ?? []).filter((effect) => effect.kind === "gamble");
  if (!gambles.length) return { effects: sumEffects(effects), outcome: describeEffects(effects, names) };
  const results = gambles.flatMap((gamble) => (lucky ? gamble.win : gamble.lose) ?? []);
  const rest = effects.filter((effect) => effect.kind !== "gamble");
  return { effects: sumEffects([...rest, ...results]), outcome: `${lucky ? "It worked" : "It did not work"}: ${describeEffects(results, names)}.` };
}

/** A seat with only the fields where `keep(value)` holds. */
const seatWhere = (seat, keep) => compactSeat(Object.fromEntries(Object.entries(seat ?? {}).filter(([, value]) => keep(value))));
/** The waiting edges with every part against you lifted: your losses and the opponent's gains. */
function liftCurses(edges) {
  const lifted = {};
  for (const [slot, twist] of Object.entries(edges ?? {})) {
    const you = seatWhere(twist?.you, (value) => value > 0);
    const them = seatWhere(twist?.them, (value) => value < 0);
    if (you || them) lifted[slot] = { ...(you ? { you } : {}), ...(them ? { them } : {}) };
  }
  return lifted;
}

/**
 * The kit after a plain, dealt effect list (gambles already settled). Reads and writes only the kit's own fields:
 * hp, maxHp, focus, spares, rerolls, cash, added, equipment, removed, flags and edges ({ next, boss }).
 */
export function applyRunEffects(kit, effects) {
  let next = { ...kit };
  for (const effect of effects ?? []) {
    const { kind } = effect;
    if (kind === "gamble") throw new Error("applyRunEffects: settle the gamble first (settleGamble)");
    if (kind === "maxHp") {
      const maxHp = Math.max(KIT_FLOORS.maxHp, next.maxHp + effect.amount);
      next = { ...next, maxHp, hp: Math.max(KIT_FLOORS.hp, Math.min(maxHp, next.hp + Math.max(0, effect.amount))) };
    } else if (kind === "hp") next = { ...next, hp: Math.max(KIT_FLOORS.hp, Math.min(next.maxHp, next.hp + effect.amount)) };
    else if (kind === "focus") next = { ...next, focus: (next.focus ?? 0) + effect.amount };
    else if (kind === "spare") next = { ...next, spares: Math.max(0, (next.spares ?? 0) + effect.amount) };
    else if (kind === "rerolls") next = { ...next, rerolls: Math.max(0, (next.rerolls ?? 0) + effect.amount) };
    else if (kind === "cash") next = { ...next, cash: Math.max(0, (next.cash ?? 0) + effect.amount) };
    else if (kind === "card" || kind === "copy") next = effect.cardId ? { ...next, added: [...(next.added ?? []), effect.cardId] } : next;
    else if (kind === "equipment") next = effect.cardId ? { ...next, equipment: [...(next.equipment ?? []), effect.cardId] } : next;
    else if (kind === "shred") next = effect.cardId ? { ...next, removed: [...(next.removed ?? []), effect.cardId] } : next;
    else if (kind === "flag.set") next = { ...next, flags: [...new Set([...(next.flags ?? []), effect.flag])] };
    else if (kind === "flag.clear") next = { ...next, flags: (next.flags ?? []).filter((flag) => flag !== effect.flag) };
    else if (kind === REMOVE_CURSE) next = { ...next, edges: liftCurses(next.edges) };
    else if (EDGE_KINDS[kind]) {
      const slot = EDGE_KINDS[kind];
      next = { ...next, edges: { ...(next.edges ?? {}), [slot]: mergeTwists(next.edges?.[slot], effect) } };
    } else throw new Error(`Unknown effect kind "${kind}"`);
  }
  return next;
}

/**
 * The edge waiting for this bout and the kit without it: a floor boss takes `edges.boss` and `edges.next` together;
 * any other bout takes `edges.next`. Returns `{ twist, kit }` (twist `{}` when none was waiting).
 */
export function takeEdge(kit, { boss = false } = {}) {
  const edges = kit.edges ?? {};
  const twist = boss ? mergeTwists(edges.next, edges.boss) : mergeTwists(edges.next, {});
  const left = boss ? {} : { ...(edges.boss ? { boss: edges.boss } : {}) };
  return { twist, kit: { ...kit, edges: left } };
}

/** The Petty Cash an effect list costs up front (its negative cash outside any gamble): unaffordable when above the kit's cash. */
export const cashCost = (effects) => -(effects ?? []).filter((effect) => effect.kind === "cash" && effect.amount < 0).reduce((sum, effect) => sum + effect.amount, 0);

/** The HP an effect list costs up front (its negative hp outside any gamble). */
export const hpCost = (effects) => -(effects ?? []).filter((effect) => effect.kind === "hp" && effect.amount < 0).reduce((sum, effect) => sum + effect.amount, 0);
