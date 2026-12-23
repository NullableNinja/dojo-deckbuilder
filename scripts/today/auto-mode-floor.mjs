// Auto's floors in the modes that had none (docs/decisions/daily/auto-mode-floors.md): how often your agent wins each
// cell of content/auto-mode-floors.json, style by style, against the cell's floors. Every style plays the same bouts
// (the same fighters, seeds and weeks), so styles compare bout for bout. Failures known today are listed in data that
// may only shrink (the ratchet). The bouts themselves are auto-mode-floor-bout.mjs; check-auto-mode-floor.mjs spreads
// them over workers.
import { readFileSync } from "node:fs";

export const FLOORS_FILE = "content/auto-mode-floors.json";
export const KNOWN_FILE = "content/auto-mode-floors-known.json";

/** The floor data on disk. */
export const readFloors = (root = ".") => JSON.parse(readFileSync(`${root}/${FLOORS_FILE}`, "utf8"));
/** The known list on disk: the failure keys allowed today. */
export const readKnown = (root = ".") => JSON.parse(readFileSync(`${root}/${KNOWN_FILE}`, "utf8")).failures;

/** The styles a cell is played by: the default style, and every other style when the cell has a `style` floor. */
export const cellStyles = (cell, styles, defaultStyle) => (cell.floors.style === undefined ? [defaultStyle] : [defaultStyle, ...styles.filter((style) => style !== defaultStyle)]);

/** Every bout to play: each cell's `bouts` bouts, by each of its styles. */
export function floorJobs(cells, styles, defaultStyle) {
  return cells.flatMap((cell) => cellStyles(cell, styles, defaultStyle).flatMap((style) => Array.from({ length: cell.bouts }, (_, index) => ({ cellId: cell.id, style, index }))));
}

/** A share of results won, with the count. */
const rateOf = (results) => ({ wins: results.filter((result) => result.won).length, bouts: results.length, win: results.length ? results.filter((result) => result.won).length / results.length : 0 });

/**
 * Each cell's rates: one per style, and for a cell with an `eachTable` floor one per table for the default style. Each
 * rate carries the key its failure is listed under (`<cell>:<style>` or `<cell>:<style>@<table>`) and its floor.
 */
export function cellRates(results, cells, defaultStyle) {
  return cells.flatMap((cell) => {
    const mine = results.filter((result) => result.cellId === cell.id);
    const styles = [...new Set(mine.map((result) => result.style))];
    const byStyle = styles.map((style) => ({ key: `${cell.id}:${style}`, cellId: cell.id, style, floor: style === defaultStyle ? cell.floors.default : cell.floors.style, ...rateOf(mine.filter((result) => result.style === style)) }));
    if (cell.floors.eachTable === undefined) return byStyle;
    const ownStyle = mine.filter((result) => result.style === defaultStyle);
    const tables = [...new Set(ownStyle.map((result) => result.table))];
    return [...byStyle, ...tables.map((table) => ({ key: `${cell.id}:${defaultStyle}@${table}`, cellId: cell.id, style: defaultStyle, table, floor: cell.floors.eachTable, ...rateOf(ownStyle.filter((result) => result.table === table)) }))];
  });
}

/** The rates under their floor. */
export const floorFailures = (rates) => rates.filter((rate) => rate.floor !== undefined && rate.win < rate.floor);

/** The ratchet: failures not on the list (new, or a cell that got harder), and listed keys that now pass. */
export function compareKnown(failures, known) {
  const failing = new Set(failures.map((failure) => failure.key));
  return { fresh: failures.filter((failure) => !known.includes(failure.key)), cleared: known.filter((key) => !failing.has(key)) };
}
