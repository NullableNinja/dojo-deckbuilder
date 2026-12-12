// Time away (docs/proposals/progression-plan.md §3.2, milestones M3 and M6): the clock that turns whole hours with the
// app closed or hidden into sparring reports and Paid Time Off, and the seeds those reports play from.
//
// Clock honesty: time accrues from clamp(now - clock, 0, window). The clock only ever moves forward: turning the device
// clock back accrues nothing and keeps the latest moment seen (at most one window ahead of now), so time "spent" in a
// borrowed future has to be waited out before anything accrues again. Jumping forward gains at most one window, once,
// never once per forward-and-back cycle (and the Timesheet still caps what reports pay).
// The wall clock only decides HOW MANY reports there are, never how a report plays: each one is a seeded bout whose
// seed comes from the sheet id and its number alone.
//
// Pure, framework-free and deterministic. The record is plain data (app/career/away.ts keeps it as paper-fu-away-v1):
//   clock    ms timestamp of the last accrual or the last moment the player was here (null: never stamped)
//   spare    ms away already counted toward the next whole hour (less than an hour), so 90 minutes and then 30 make two
//   drill    the fighter left training ("Before you go"), or null for the last fighter played
//   pending  reports earned and not yet played, at most maxReports (with the sheet being played)
//   seq      how many sheets have been started, so each sheet id is new
//   sheet    the sheet being played: { id, fighterId, style, edition, count }, or null
//   slip     the last filed sheet, waiting to be read ("While you were out"), or null
//
// Rules (content/away.json): { hoursPerReport, maxReports, difficulty }.

export const HOUR_MS = 3_600_000;
const whole = (value) => Math.max(0, Math.floor(Number(value) || 0));
const text = (value) => (typeof value === "string" && value ? value : null);

/** Every reason an away rules block cannot be used (empty when it can). */
export function validateAwayRules(rules) {
  const errors = [];
  if (!rules || typeof rules !== "object") return ["away: not an object"];
  if (!Number.isInteger(rules.hoursPerReport) || rules.hoursPerReport < 1) errors.push("away: hoursPerReport must be a whole number of hours, at least 1");
  if (!Number.isInteger(rules.maxReports) || rules.maxReports < 0) errors.push("away: maxReports must be a whole number");
  if (typeof rules.difficulty !== "string" || !rules.difficulty) errors.push("away: difficulty must name a difficulty");
  if (rules.mode !== undefined && (typeof rules.mode !== "string" || !rules.mode)) errors.push("away: mode must name a mode");
  return errors;
}

export const emptyAway = () => ({ version: 1, clock: null, spare: 0, drill: null, pending: 0, seq: 0, sheet: null, slip: null });

const num = (value) => (Number.isFinite(value) ? value : 0);

/** One report's facts from a stored slip, or null when they cannot be shown (a save is data). */
function readFacts(raw) {
  if (!raw || typeof raw !== "object" || !Number.isInteger(raw.n) || raw.n < 1 || !text(raw.opponentId)) return null;
  const bigHit = raw.bigHit && typeof raw.bigHit === "object" && num(raw.bigHit.damage) > 0 ? { damage: whole(raw.bigHit.damage), card: typeof raw.bigHit.card === "string" ? raw.bigHit.card : "" } : null;
  return {
    n: raw.n, opponentId: raw.opponentId, won: raw.won === true, rounds: whole(raw.rounds),
    hp: whole(raw.hp), maxHp: whole(raw.maxHp), foeHp: whole(raw.foeHp), foeMaxHp: whole(raw.foeMaxHp),
    bigHit, promotions: whole(raw.promotions), reversals: whole(raw.reversals),
  };
}

/** A filed slip read from storage, or null: every report it shows is checked, so a damaged save never breaks the page. */
export function readSlip(raw) {
  if (!raw || typeof raw !== "object" || !text(raw.id) || !text(raw.fighterId) || !Array.isArray(raw.reports)) return null;
  const reports = raw.reports.map(readFacts).filter(Boolean);
  const paidRaw = raw.paid && typeof raw.paid === "object" ? raw.paid : {};
  const paid = Object.fromEntries(reports.map((report) => [report.n, whole(paidRaw[report.n])]));
  return {
    id: raw.id, fighterId: raw.fighterId, style: text(raw.style) ?? "", edition: text(raw.edition) ?? "", reports, paid,
    merit: whole(raw.merit), short: whole(raw.short), filedAt: typeof raw.filedAt === "string" ? raw.filedAt : "",
  };
}

/**
 * A record read from storage (a save is data, so every field is checked). `maxReports` caps the reports waiting and a
 * sheet's size, so an edited save cannot ask for thousands of bouts.
 */
export function readAway(raw, maxReports = Infinity) {
  if (!raw || typeof raw !== "object") return emptyAway();
  const clock = Number.isFinite(raw.clock) && raw.clock > 0 ? raw.clock : null;
  const count = Math.min(whole(raw.sheet?.count), maxReports);
  const sheet = raw.sheet && typeof raw.sheet === "object" && text(raw.sheet.id) && text(raw.sheet.fighterId) && count > 0
    ? { id: raw.sheet.id, fighterId: raw.sheet.fighterId, style: text(raw.sheet.style) ?? "", edition: text(raw.sheet.edition) ?? "", count }
    : null;
  return {
    version: 1, clock, spare: Math.min(whole(raw.spare), HOUR_MS - 1), drill: text(raw.drill),
    pending: Math.min(whole(raw.pending), Math.max(0, maxReports - (sheet?.count ?? 0))), seq: whole(raw.seq), sheet, slip: readSlip(raw.slip),
  };
}

/**
 * Whole hours away since `clock`, honestly. Never stamped: none, and the baseline is now. Set back (now before the
 * clock): none, and the baseline stays where it was (at most `maxHours` ahead of now), so a borrowed future is waited
 * out. A long absence gives at most `maxHours`. The part-hour left over is kept in `spare`, so 90 minutes away and then
 * 30 more make two hours. Returns { hours, clock, spare }.
 */
export function hoursAway(clock, now, maxHours, spare = 0) {
  if (!Number.isFinite(now)) return { hours: 0, clock, spare };
  if (clock === null || !Number.isFinite(clock)) return { hours: 0, clock: now, spare: 0 };
  if (now < clock) return { hours: 0, clock: Math.min(clock, now + maxHours * HOUR_MS), spare };
  const away = now - clock + spare;
  const hours = Math.floor(away / HOUR_MS);
  if (hours >= maxHours) return { hours: maxHours, clock: now, spare: 0 };
  return { hours, clock: now, spare: away - hours * HOUR_MS };
}

/** Reports a record may still earn: the cap counts the ones waiting and the sheet being played. */
const reportRoom = (record, rules) => Math.max(0, rules.maxReports - record.pending - (record.sheet?.count ?? 0));

/**
 * Accrue time away up to `now`. `ptoHours` is the longest absence Paid Time Off can still use (engine/economy/paid-time-off.mjs
 * fillHours). Returns { record, hours, reports, ptoHours }: the record with its new clock and pending reports, the
 * whole hours away, the reports they earned (one per hoursPerReport, up to maxReports waiting) and the hours of Paid
 * Time Off to bank.
 */
export function accrueAway(record, rules, now, { ptoHours = 0 } = {}) {
  const current = readAway(record, rules.maxReports);
  const window = Math.max(rules.maxReports * rules.hoursPerReport, ptoHours, 1);
  const away = hoursAway(current.clock, now, window, current.spare);
  const reports = Math.min(Math.floor(away.hours / rules.hoursPerReport), reportRoom(current, rules));
  return {
    record: { ...current, clock: away.clock, spare: away.spare, pending: current.pending + reports },
    hours: away.hours, reports, ptoHours: Math.min(away.hours, ptoHours),
  };
}

/**
 * The player is here now: time from here on is not time away. The clock never moves back (a clock set back is waited
 * out, see hoursAway), and the part-hour already away is kept.
 */
export function markPresent(record, now) {
  const current = readAway(record);
  if (!Number.isFinite(now)) return current;
  return { ...current, clock: current.clock === null ? now : Math.max(current.clock, now) };
}

// ---- Sheets and seeds --------------------------------------------------------------------------------------------

/** A whole number from text (FNV-1a), never 0. */
export function seedOf(textValue) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < textValue.length; index += 1) hash = Math.imul(hash ^ textValue.charCodeAt(index), 0x01000193) >>> 0;
  return (hash & 0x7fffffff) || 1;
}

/** Report `n`'s seed: from the sheet id and the number alone (`away:<sheetId>:<n>`), never from the clock. */
export const reportSeed = (sheetId, n) => seedOf(`away:${sheetId}:${n}`);

/** The sparring partner for a seed: any fighter on the roster but the drilled one, picked from the seed. */
export function sparringPartner(seed, roster, fighterId) {
  const others = roster.filter((id) => id !== fighterId);
  if (!others.length) return fighterId;
  return others[seedOf(`partner:${seed}`) % others.length];
}

/**
 * Start a sheet from the reports waiting: the fighter, their Auto style and the printing are fixed on it, so every
 * report replays the same however the player's settings change later. Null when nothing waits or a sheet is already
 * being played. Returns { record, sheet }.
 */
export function startSheet(record, { profileId, fighterId, style, edition }) {
  const current = readAway(record);
  if (current.sheet || current.pending <= 0 || !fighterId) return null;
  const sheet = { id: `${profileId || "guest"}:${current.seq + 1}`, fighterId, style: style ?? "", edition: edition ?? "", count: current.pending };
  return { record: { ...current, pending: 0, seq: current.seq + 1, sheet }, sheet };
}

/** Each report on a sheet: its number, seed and sparring partner. */
export const sheetReports = (sheet, roster) => Array.from({ length: sheet.count }, (_, index) => {
  const n = index + 1;
  const seed = reportSeed(sheet.id, n);
  return { n, seed, fighterId: sheet.fighterId, opponentId: sparringPartner(seed, roster, sheet.fighterId), style: sheet.style, edition: sheet.edition };
});

/** The sheet filed: it leaves the record and its slip waits to be read. */
export function fileSheet(record, slip) {
  const current = readAway(record);
  if (!current.sheet || current.sheet.id !== slip.id) return current;
  return { ...current, sheet: null, slip };
}

/** The slip read and put away ("Collect"). */
export const collectSlip = (record) => ({ ...readAway(record), slip: null });
