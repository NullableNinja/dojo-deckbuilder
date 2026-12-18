// The Night Shift (framework §6.5, SM2-157, SM2-201): one seeded chapter board a day, the same for everyone (the day
// picks the chapter and the seed; nothing from the player's save goes in), with an archive of every night worked that
// never expires and a count of nights that never resets. No streak, nothing lost for a night missed. A night is played
// in the run slot while the arc's run waits parked beside it, so it never overwrites the act run. Pure.
import { stream } from "./streams.mjs";
import { arcLive } from "./availability.mjs";

/** Days are local calendar dates, "YYYY-MM-DD". */
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The package's playable chapters of live arcs, in the Saga's order (the Night Shift's rota; never a coming-soon case). */
export function nightRota(pkg) {
  const arcs = (pkg.meta.saga?.arcs ?? [...pkg.arcs.keys()]).filter((id) => arcLive(pkg, id)).map((id) => pkg.arcs.get(id)).filter(Boolean);
  return arcs.flatMap((arc) => arc.chapters.filter((id) => pkg.chapters.get(id)?.playable).map((chapterId) => ({ arcId: arc.id, chapterId })));
}

/** The night's chapter and seed for a day: the same for every player, drawn from the day alone. */
export function nightShiftFor(pkg, day) {
  if (!DAY.test(String(day))) throw new Error(`A Night Shift day is YYYY-MM-DD, not ${day}`);
  const rota = nightRota(pkg);
  if (!rota.length) return null;
  const rng = stream(1, `night-shift:${day}`, 0);
  const pick = rota[Math.floor(rng.next() * rota.length)];
  return { day, ...pick, seed: (Math.floor(rng.next() * 2 ** 31) >>> 0) || 1 };
}

/** The Night Shift record: nights worked (never reset) and the archive, one entry per day, oldest first. */
export function nightsOf(saga) {
  const record = saga?.nights;
  const archive = Array.isArray(record?.archive) ? record.archive.filter((entry) => entry && DAY.test(String(entry.day))) : [];
  return { worked: Number.isInteger(record?.worked) ? record.worked : archive.length, archive };
}

/**
 * Files a finished night: the first result for a day is kept (a replay of the same night changes nothing), the count
 * goes up once per day. The entry is small on purpose (the archive never expires).
 */
export function fileNight(saga, { day, chapterId, won, rolls, level }) {
  const nights = nightsOf(saga);
  if (nights.archive.some((entry) => entry.day === day)) return saga;
  const entry = { day, chapterId, won: Boolean(won), rolls: rolls ?? 0, level: level ?? 0 };
  const archive = [...nights.archive, entry].sort((a, b) => a.day.localeCompare(b.day));
  return { ...saga, nights: { worked: nights.worked + 1, archive } };
}
