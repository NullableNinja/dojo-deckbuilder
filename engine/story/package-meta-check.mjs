// The validator's rules for package.json's own fields: every arc the Saga lists exists, every alias names a fighter or
// a speaker, and each Night Book page that closes an act (`saga.actPages`, RT-P3) belongs to one of the Saga's acts
// and is a title plus one to four lines within the line budget, so it reads on a phone without a scroll. Called by
// package-check.mjs; reports through its collector. Pure.

/** The most lines an act page carries. */
export const ACT_PAGE_LINES = 4;

/** Checks package.json's Saga arcs, aliases and act pages (`arcs` maps an arc id to its file; `refs` the catalog). */
export function checkPackageMeta(report, meta, arcs, refs, lineLimit) {
  for (const id of meta.saga?.arcs ?? []) if (!arcs.has(id)) report.error("package.json", "saga.arcs", `"${id}" has no arcs/${id}.json.`);
  for (const [alias, id] of Object.entries(meta.aliases ?? {})) if (!refs.fighters.has(id) && !refs.speakers.has(id)) report.error("package.json", `aliases.${alias}`, `"${id}" is not a fighter or a speaker.`);
  checkActPages(report, meta.saga, lineLimit);
}

function checkActPages(report, saga, lineLimit) {
  const acts = new Set(saga?.acts ?? []);
  for (const [act, page] of Object.entries(saga?.actPages ?? {})) {
    const at = `saga.actPages.${act}`;
    if (!acts.has(act)) report.error("package.json", at, `"${act}" is not one of the Saga's acts (${[...acts].join(", ")}).`);
    if (typeof page?.title !== "string" || !page.title.trim()) report.error("package.json", `${at}.title`, "an act page needs a title.");
    const lines = Array.isArray(page?.lines) ? page.lines : [];
    if (lines.length < 1 || lines.length > ACT_PAGE_LINES) report.error("package.json", `${at}.lines`, `an act page has 1 to ${ACT_PAGE_LINES} lines; it has ${lines.length}.`);
    for (const [index, line] of lines.entries()) if (typeof line !== "string" || line.length > lineLimit) report.error("package.json", `${at}.lines[${index}]`, `a line is text of at most ${lineLimit} characters.`);
  }
}
