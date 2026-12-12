// Which booster series and whole printings this career has completed, for rewards that are derived from completion
// (series titles in content/cosmetics.json, the Workshop's series Gold Stars). Framework-free; reads the career store.
import { careerStore, economy, type CareerSnapshot, type SeriesStatus } from "../career/career.ts";

export type SeriesTally = { complete: ReadonlySet<string>; printings: ReadonlySet<string> };
const NO_SERIES: SeriesTally = { complete: new Set(), printings: new Set() };

/**
 * The completed series and the printings whose every series is complete. A retired First Printing booster a career
 * completed counts as the series it became too (its `successor`), so what that series earns (its title) stays earned.
 */
export function tallySeries(series: SeriesStatus[]): SeriesTally {
  const complete = new Set(series.filter((entry) => entry.complete).flatMap((entry) => entry.successor ? [entry.id, entry.successor] : [entry.id]));
  const editions = new Set(series.map((entry) => entry.edition));
  const printings = new Set([...editions].filter((edition) => series.every((entry) => entry.edition !== edition || entry.complete)));
  return { complete, printings };
}

/** The tally for the career on this device: everything when the build unlocks everything, nothing without a career. */
export function seriesTally(snapshot: CareerSnapshot = careerStore.get()): SeriesTally {
  if (snapshot.status === "everything") return tallySeries(economy.boosters.map((pack) => ({ id: pack.id, edition: pack.edition ?? "first-printing", complete: true }) as SeriesStatus));
  return snapshot.state ? tallySeries(economy.seriesStatus(snapshot.state)) : NO_SERIES;
}

/** A series' display name, without the printing suffix the mirrors carry. */
export function seriesName(seriesId: string) {
  const pack = economy.boosters.find((entry) => entry.id === seriesId);
  return (pack?.name ?? seriesId).replace(economy.packs.secondPrinting.nameSuffix, "");
}
