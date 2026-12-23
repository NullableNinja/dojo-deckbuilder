// Lost & Found's row on Today (app/today/today-rows.ts): read from the install record and the career, never written.
import packsJson from "../data/packs-rules.json" with { type: "json" };
import { careerStore, economy, type CareerState } from "../career/career.ts";
import { saveStorage } from "../platform/save-store.ts";
import type { TodayRow } from "../today/today-rows.ts";
import { filedMatchToday, foundPack, localDay, peekRecord, pickedInCareer, picksPerDay, todayStatus, type LostAndFoundEconomy } from "./lost-and-found-pack.ts";

const opener = economy as unknown as LostAndFoundEconomy<CareerState>;
const OFF = { shown: false, done: false, label: "Lost & Found", note: "" };

/** The row, built when the registry is read. */
export const lostAndFoundRow = (): TodayRow => ({
  id: "lost-and-found",
  route: { page: "collection" },
  status(now) {
    const picks = picksPerDay(packsJson.earnRules);
    const career = careerStore.get();
    if (picks < 1 || career.status !== "career" || !career.state || career.state.openDojo) return OFF;
    const day = localDay(now);
    const record = peekRecord(saveStorage);
    // Before the first visit there is no salt yet: any salt answers "is there anything left to find?".
    const open = filedMatchToday(career.state.receipts, packsJson.earnRules.modes.map((entry) => entry.mode), day);
    return todayStatus(record, foundPack(opener, career.state, day, record?.salt ?? 1), day, picks, open, pickedInCareer(career.state.claimedGrants, day));
  },
});
