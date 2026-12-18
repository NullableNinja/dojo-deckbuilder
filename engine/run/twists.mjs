// Twists on a Ladder bout: a seat-only change to the engine position (engine/positions.mjs seats), the same shape for
// an elite's twist, a floor boss's Case, the day's Building Notice and an incident's edge (`{ you?, them? }` with hp,
// focus and an Equipment count). Every pick is by data band, floor index or a stable hash; nothing names an id.
import { hashText, pickByWeight } from "./seeds.mjs";

/** Seat index of each side of a Ladder bout's position. */
const SEAT_OF = /* @__PURE__ */ Object.freeze({ you: 0, them: 1 });

function twistSeat(seat, change, dealEquipment, seatIndex) {
  if (!change) return seat;
  const next = { ...seat };
  if (change.hp) {
    next.hp = Math.max(1, (seat.hp ?? seat.maxHp ?? 1) + change.hp);
    if (Number.isFinite(seat.maxHp)) next.maxHp = Math.max(seat.maxHp, next.hp);
  }
  if (change.focus) next.focus = Math.max(0, (seat.focus ?? 0) + change.focus);
  if (change.equipment > 0) {
    if (!dealEquipment) throw new Error("applyTwist: an Equipment twist needs an equipment dealer");
    next.equipment = [...(seat.equipment ?? []), ...Array.from({ length: change.equipment }, () => dealEquipment(seatIndex))];
  }
  return next;
}

/**
 * The seats `[you, them]` after a seat-only twist. HP never drops below 1 and a seat's Max HP rises to fit added HP;
 * Focus never drops below 0. Equipment is dealt by `options.dealEquipment(seatIndex)` (the run's printing, seeded).
 */
export function applyTwist(seats, twist, { dealEquipment } = {}) {
  const out = [...seats];
  for (const [side, index] of Object.entries(SEAT_OF)) out[index] = twistSeat(seats[index] ?? {}, twist?.[side], dealEquipment, index);
  return out;
}

/** The band a floor plays in (`floors[].band`, else early / mid / late by thirds). */
export const bandOf = (config, floor) => config.floors[floor]?.band ?? ["early", "mid", "late"][Math.min(2, Math.floor((3 * floor) / config.floors.length))];

/** The twist an elite carries on a floor, from the floor's `eliteTwists` pool (seeded), or null. */
export function eliteTwistFor(config, floor, rng) {
  const pool = config.eliteTwists?.[config.floors[floor]?.eliteTwists ?? bandOf(config, floor)] ?? [];
  return pickByWeight(rng, pool, (twist) => twist.weight ?? 1);
}

/** The Case a floor boss carries from `bossCasesFrom` up (seeded, by band), or null below it. */
export function bossCaseFor(config, floor, rng) {
  if (floor < (config.bossCasesFrom ?? Infinity)) return null;
  const band = bandOf(config, floor);
  return pickByWeight(rng, (config.bossCases ?? []).filter((entry) => !entry.bands?.length || entry.bands.includes(band)), (entry) => entry.weight ?? 1);
}

/** Extra opponent HP from Reputation: from `reputation.fromFloor`, a share of the Max HP gained this run (rounded down). */
export function reputationHp(config, floor, maxHpGained) {
  const rule = config.reputation;
  if (!rule || floor < rule.fromFloor || maxHpGained <= 0) return 0;
  return Math.floor(maxHpGained * (rule.opponentHpPerMaxHpGained ?? 0));
}

/** The day's Building Notice: the same for everyone on a local date key ("2026-12-12"). */
export const noticeFor = (dateKey, notices) => (notices?.length ? notices[hashText(`notice:${dateKey}`) % notices.length] : null);

/** A local date key for `noticeFor` ("YYYY-MM-DD" in the viewer's own time zone); the caller passes the date. */
export function localDateKey(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
