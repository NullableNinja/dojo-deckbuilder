// JSON comments: content files document themselves with "$comment" keys (the JSON Schema convention). They are for
// people editing the file; no screen shows them. The build drops them from every JSON module it bundles, so the notes
// cost nothing in the download (Home's first paint carried about 4 KB of them, gzip). Node reads the files unchanged.
// Framework-free so the build plugin and the tests share it.

export const COMMENT_KEY = "$comment";

/** A note: a "$comment" key holding text. A "$comment" holding anything else is data (a schema describing the key). */
const isNote = (key, item) => key === COMMENT_KEY && typeof item === "string";

/** A copy of `value` without its notes, at any depth. Arrays and other values are copied as they are. */
export function withoutComments(value) {
  if (Array.isArray(value)) return value.map(withoutComments);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).filter(([key, item]) => !isNote(key, item)).map(([key, item]) => [key, withoutComments(item)]));
}

/** The JSON text without its comments, or null when it has none (the build then leaves the module untouched). */
export function stripJsonComments(text) {
  if (!text.includes(`"${COMMENT_KEY}"`)) return null;
  return JSON.stringify(withoutComments(JSON.parse(text)));
}

/** A JSON module id the build bundles from the project's own files (not node_modules, not a virtual module). */
export const isContentJson = (id) => /\.json(?:$|\?)/.test(id) && !id.includes("/node_modules/") && !id.startsWith("\0");
