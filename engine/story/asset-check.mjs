// story:check's art rule for live cases (owner, Dec 18: a live case stays playable while its pictures are still being
// drawn). Every picture a live arc names, by kind: its cover, each chapter's title card, board and place, every scene
// backdrop and every speaker's portrait. A picture with no file must have a declared fallback for its kind
// (content/story/asset-fallbacks.json), or the check fails. Coming-soon arcs are not checked: nobody can open them.
// Pure: the files are passed in as ids (scripts/lib/story-package-fs.mjs loadRefs).
import { arcIsLive } from "./availability.mjs";

/** Every string under a key named `key`, anywhere in a value. */
function valuesOf(value, key, found = new Set()) {
  if (Array.isArray(value)) for (const item of value) valuesOf(item, key, found);
  else if (value && typeof value === "object") for (const [name, inner] of Object.entries(value)) {
    if (name === key && typeof inner === "string") found.add(inner);
    else valuesOf(inner, key, found);
  }
  return found;
}

/** The pictures one chapter names: [kind, id, whether the file is there]. */
function chapterPictures(entry, refs) {
  const { chapter, board, script } = entry;
  const backdrops = new Set([chapter.location, ...valuesOf(script, "backdrop")].filter(Boolean));
  return [
    ...(chapter.titleCard ? [["titleCard", chapter.titleCard, refs.art.has(chapter.titleCard)]] : []),
    ...(board?.art ? [["board", board.art, refs.art.has(board.art)]] : []),
    ...[...backdrops].map((id) => ["backdrop", id, refs.art.has(id)]),
    // A speaker who is a fighter is drawn from their card; anyone else (a temp, the Board) has no picture of their own.
    ...[...valuesOf(script, "speaker")].map((id) => ["portrait", id, refs.fighters.has(id)]),
  ];
}

/**
 * The live cases' pictures: `missing` lists each one with no file and the fallback it shows instead (for the art
 * requests), and `errors` each one whose kind declares no fallback.
 */
export function liveAssetReport(raw, refs, fallbacks) {
  const sagaMeta = raw.package?.saga;
  const chapters = new Map(raw.chapters.map((entry) => [entry.chapter.id, entry]));
  const missing = [];
  const errors = [];
  for (const arc of raw.arcs.filter((candidate) => arcIsLive(sagaMeta, candidate))) {
    const pictures = [...(arc.cover ? [["cover", arc.cover, refs.art.has(arc.cover)]] : []), ...arc.chapters.flatMap((id) => (chapters.has(id) ? chapterPictures(chapters.get(id), refs) : []))];
    const seen = new Set();
    for (const [kind, id, present] of pictures) {
      if (present || seen.has(`${kind}:${id}`)) continue;
      seen.add(`${kind}:${id}`);
      if (fallbacks[kind]) missing.push({ arc: arc.id, kind, id, fallback: fallbacks[kind] });
      else errors.push(`arcs/${arc.id}.json: the live case names a ${kind} "${id}" with no file and no fallback (content/story/asset-fallbacks.json).`);
    }
  }
  return { missing, errors };
}
