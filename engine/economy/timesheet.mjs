// The Timesheet (docs/proposals/progression-plan.md §3.4): one daily allowance for Merit earned without the player
// making the decisions. Ladder auto-battle, auto-continue, offline sparring reports and Auto turns finished unwatched
// (Skip to result, a hidden tab, a relaunch) all charge the same ledger. Hand play is never charged.
//
// Pure, framework-free and deterministic. Days are local calendar days as "YYYY-MM-DD" strings (the receipts' `day`);
// the wall clock only decides which day a charge lands on, never how much a bout earned.
//
// The ledger is plain data kept on the career record: { day, used, carried, bySource }.
//   day       the day this ledger is open for
//   used      Merit charged on `day`, from today's allowance and then from the bank
//   carried   banked Merit still unspent: unused allowance from earlier days, at most carryDays x dailyMerit
//   bySource  Merit charged on `day` by source, for receipts and per-source shares (offline takes at most a third)
//
// Rules (content/packs.json earnRules.timesheet): { dailyMerit, carryDays, sources: { [id]: { dayShare?, dayMerit?, room?, free? } }, exempt? }.
// `dayMerit` (or `dayShare` of dailyMerit) caps what a source charges a day; sources naming the same `room` share that cap (the Ladder's auto-battle
// and auto-continue are one room). A `free` source is named for its Clearance weight only: it is never charged, so a
// Ladder reel the player watched pays in full (owner, Dec 17: "STOP PENALIZING AUTO").
// `exempt.events` lists match event kinds never charged to the Timesheet (owner, Dec 12: Story Mode is finite chapter
// content, not farmable, so its bouts always pay in full however they were played). An exempt match still counts toward
// the Clearance Level by how it was played; only the daily allowance is not touched.

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const whole = (value) => Math.max(0, Math.floor(Number(value) || 0));

/** Every reason a Timesheet rules block cannot be used (empty when it can). */
export function validateTimesheetRules(rules) {
  const errors = [];
  if (!rules || typeof rules !== "object") return ["timesheet: not an object"];
  if (!Number.isInteger(rules.dailyMerit) || rules.dailyMerit < 0) errors.push("timesheet: dailyMerit must be a whole number");
  if (!Number.isInteger(rules.carryDays) || rules.carryDays < 0) errors.push("timesheet: carryDays must be a whole number");
  const sources = rules.sources && typeof rules.sources === "object" ? Object.entries(rules.sources) : [];
  if (!sources.length) errors.push("timesheet: no sources");
  for (const [id, source] of sources) {
    if (!/^[a-z][a-z-]*$/.test(id)) errors.push(`timesheet source ${id}: id must be lowercase words`);
    if (source?.dayShare !== undefined && !(source.dayShare > 0 && source.dayShare <= 1)) errors.push(`timesheet source ${id}: dayShare must be in (0, 1]`);
    if (source?.dayMerit !== undefined && !(Number.isInteger(source.dayMerit) && source.dayMerit >= 0)) errors.push(`timesheet source ${id}: dayMerit must be a whole number`);
    if (source?.dayMerit !== undefined && source?.dayShare !== undefined) errors.push(`timesheet source ${id}: give dayMerit or dayShare, not both`);
    if (source?.room !== undefined && !(typeof source.room === "string" && /^[a-z][a-z-]*$/.test(source.room))) errors.push(`timesheet source ${id}: room must be lowercase words`);
    if (source?.free !== undefined && typeof source.free !== "boolean") errors.push(`timesheet source ${id}: free must be true or false`);
  }
  const roomShares = new Map();
  for (const [id, source] of sources) {
    if (source?.room === undefined) continue;
    const cap = dayCap(rules, id);
    if (roomShares.has(source.room) && roomShares.get(source.room) !== cap) errors.push(`timesheet source ${id}: every source in room ${source.room} needs the same daily cap`);
    roomShares.set(source.room, cap);
  }
  if (rules.exempt !== undefined) {
    const events = rules.exempt?.events;
    if (!Array.isArray(events) || !events.every((kind) => typeof kind === "string" && /^[a-z][a-z-]*$/.test(kind))) errors.push("timesheet exempt.events: must be a list of event kinds");
    if (typeof rules.exempt?.label !== "string" || !rules.exempt.label) errors.push("timesheet exempt.label: the payroll line's words");
  }
  return errors;
}

/** Whether a match of this event kind is never charged to the Timesheet (rules.exempt.events). */
export const timesheetExempt = (rules, event) => Boolean(event) && Boolean(rules?.exempt?.events?.includes(event));

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from, to) {
  const utc = (day) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

/** An empty ledger: a new career, or a record from before the Timesheet, starts with nothing banked. */
const emptyTimesheet = (day = null) => ({ day, used: 0, carried: 0, bySource: {} });

/**
 * A ledger read from storage (a save is data, so every field is checked). A career saved before the Timesheet has
 * only the old per-table cap (`capped["auto-battle"]`): its Merit counts as today's Ladder auto-battle use, and
 * nothing is banked ("no carry").
 */
export function readTimesheet(raw, legacyCapped = null) {
  if (raw && typeof raw === "object") {
    const day = typeof raw.day === "string" && DAY.test(raw.day) ? raw.day : null;
    const bySource = Object.fromEntries(Object.entries(raw.bySource && typeof raw.bySource === "object" ? raw.bySource : {})
      .filter(([id]) => /^[a-z][a-z-]*$/.test(id)).map(([id, merit]) => [id, whole(merit)]).filter(([, merit]) => merit > 0));
    return { day, used: whole(raw.used), carried: whole(raw.carried), bySource };
  }
  const legacy = legacyCapped?.["auto-battle"];
  if (legacy && typeof legacy.day === "string" && DAY.test(legacy.day) && whole(legacy.merit) > 0) {
    return { day: legacy.day, used: whole(legacy.merit), carried: 0, bySource: { "ladder-auto": whole(legacy.merit) } };
  }
  return emptyTimesheet();
}

/**
 * The ledger as it stands on `day`. A later day banks what earlier days left unused (today's leftover plus a full
 * allowance for each day missed in between), up to carryDays of allowance. An earlier day (the clock was set back)
 * or no day changes nothing: the charge lands on the ledger's own day, so turning the clock back never refills it.
 */
export function openTimesheet(sheet, rules, day) {
  const ledger = sheet ?? emptyTimesheet();
  if (typeof day !== "string" || !DAY.test(day)) return ledger;
  if (ledger.day === null) return { ...emptyTimesheet(day), carried: ledger.carried };
  const gap = daysBetween(ledger.day, day);
  if (gap <= 0) return ledger;
  const bankCap = rules.dailyMerit * rules.carryDays;
  const leftToday = Math.max(0, rules.dailyMerit - ledger.used);
  const banked = Math.min(bankCap, ledger.carried + leftToday + (gap - 1) * rules.dailyMerit);
  return { day, used: 0, carried: banked, bySource: {} };
}

/**
 * What the brass meter shows on `day`: today's use against the allowance, the bank, and what is still available.
 * With `source`, the meter is that source's room (its daily cap and what its room charged today), so the Ladder shows
 * the Ladder's room and the mat its own; a source without a cap of its own reads the whole day.
 */
export function timesheetStatus(sheet, rules, day, source = null) {
  const ledger = openTimesheet(sheet, rules, day);
  const whole = wholeDayStatus(ledger, rules);
  const cap = source ? dayCap(rules, source) : null;
  if (cap === null) return whole;
  const used = roommates(rules, source).reduce((sum, id) => sum + (ledger.bySource[id] ?? 0), 0);
  const available = Math.max(0, Math.min(whole.available, cap - used));
  return { ...whole, allowance: cap, used, leftToday: Math.max(0, cap - used), carried: 0, bankedDays: 0, bankCap: 0, available, full: available <= 0 };
}

/** The whole day's meter: the allowance, today's use, the bank and what is available across every source. */
function wholeDayStatus(ledger, rules) {
  const allowance = rules.dailyMerit;
  const leftToday = Math.max(0, allowance - ledger.used);
  const available = leftToday + ledger.carried;
  return {
    day: ledger.day, allowance, used: ledger.used, leftToday, carried: ledger.carried,
    bankedDays: allowance > 0 ? Math.floor(ledger.carried / allowance) : 0,
    bankCap: allowance * rules.carryDays,
    available, full: available <= 0, bySource: { ...ledger.bySource },
  };
}

/** The sources that share `source`'s daily cap: those naming its `room`, or the source alone. */
const roommates = (rules, source) => {
  const room = rules.sources?.[source]?.room;
  return room === undefined ? [source] : Object.keys(rules.sources).filter((id) => rules.sources[id]?.room === room);
};

/** The most a source (with its room) may charge in a day: its dayMerit, else its dayShare of dailyMerit; null for no cap of its own. */
export function dayCap(rules, source) {
  const entry = rules.sources?.[source];
  if (entry?.dayMerit !== undefined) return entry.dayMerit;
  return entry?.dayShare === undefined ? null : Math.floor(rules.dailyMerit * entry.dayShare);
}

/** Merit a source may still charge today: what is available, and within its room's daily cap if it has one. */
export function sourceRoom(sheet, rules, day, source) {
  return timesheetStatus(sheet, rules, day, source).available;
}

/**
 * Charge `merit` earned without the player to `source` on `day`. Today's allowance is spent first, then the bank. Pays
 * what fits and returns { sheet, paid, asked, short }. `unpaid` ("Keep going unpaid") charges and pays nothing. An unknown
 * source is refused (pays nothing), so a new way to earn unattended must be named in the data first.
 */
export function chargeTimesheet(sheet, rules, { day, source, merit, unpaid = false }) {
  const asked = whole(merit);
  const ledger = openTimesheet(sheet, rules, day);
  if (!rules.sources?.[source]) return { sheet: ledger, paid: 0, asked, short: asked, refused: "unknown-source" };
  if (rules.sources[source].free) return { sheet: ledger, paid: asked, asked, short: 0, free: true };
  if (unpaid) return { sheet: ledger, paid: 0, asked, short: asked, unpaid: true };
  const paid = Math.min(asked, sourceRoom(ledger, rules, ledger.day, source));
  const fromToday = Math.min(paid, Math.max(0, rules.dailyMerit - ledger.used));
  const next = {
    day: ledger.day,
    used: ledger.used + paid,
    carried: ledger.carried - (paid - fromToday),
    bySource: paid ? { ...ledger.bySource, [source]: (ledger.bySource[source] ?? 0) + paid } : ledger.bySource,
  };
  return { sheet: next, paid, asked, short: asked - paid };
}

/**
 * Two devices' ledgers merged (a career import or cloud sync): the later day wins; on the same day the larger use and
 * the smaller bank, so merging never mints allowance.
 */
export function mergeTimesheets(left, right) {
  const a = readTimesheet(left), b = readTimesheet(right);
  if (a.day === null) return b.day === null ? { ...a, carried: Math.min(a.carried, b.carried) } : b;
  if (b.day === null) return a;
  const order = daysBetween(a.day, b.day);
  if (order > 0) return b;
  if (order < 0) return a;
  const sources = new Set([...Object.keys(a.bySource), ...Object.keys(b.bySource)]);
  return { day: a.day, used: Math.max(a.used, b.used), carried: Math.min(a.carried, b.carried), bySource: Object.fromEntries([...sources].map((id) => [id, Math.max(a.bySource[id] ?? 0, b.bySource[id] ?? 0)])) };
}

/**
 * A match receipt tagged with how it was played, as the reward door files it (app/career/career.ts fileResult): a bout
 * played by hand carries no tag; any other source names itself, with "Keep going unpaid" and a watched reel's speed
 * when they apply, and a watched reel's seconds on screen and beats. A preview of the same filing (the Ladder reel's
 * "+N Merit" stamp) tags it the same way.
 */
export function timesheetReceipt(receipt, source, { unpaid = false, speed = 1, watchedSeconds, reelBeats, reelSeconds } = {}) {
  if (source === "hand") return receipt;
  const tenths = (value) => Math.round(value * 10) / 10;
  const seconds = Number.isFinite(watchedSeconds) ? { watchedSeconds: tenths(watchedSeconds) } : {};
  const beats = Number.isInteger(reelBeats) && reelBeats > 0 ? { reelBeats } : {};
  const planned = Number.isFinite(reelSeconds) && reelSeconds > 0 ? { reelSeconds: tenths(reelSeconds) } : {};
  return { ...receipt, timesheet: { source, ...(unpaid ? { unpaid: true } : {}), ...(speed > 1 ? { speed } : {}), ...seconds, ...beats, ...planned } };
}
