// The screenplay-style Markdown script (framework §2.4, SM2-109): a writer may deliver `script.md` instead of
// `script.json`. `parseScriptMd` turns the Markdown into the script JSON the engine reads; `renderScriptMd` writes a
// script JSON back as Markdown, and the two round-trip (render then parse gives the same JSON). Pure and
// framework-free: names resolve through a function the caller passes, and nothing here names a story, scene or speaker.
//
//   # <chapter>.open @ <backdrop>
//   CAST: <a speaker's name> (left), <another> (right)
//   NIGHT BOOK: A caption, by its delivery.
//   NAME [pose, expression]: A spoken line.
//   NAME {reveals <canon event>}: A line that reveals a canon event.
//   ? A choice's prompt
//     - An option {flag arc.<name>; xp +3}
//     - Another option {goto <chapter>.<scene>}
//   NAME {when arc.<name>}: A line shown only when the flag is set.
//
// The full grammar, with an example, is in docs/story/story-package-guide.md ("Scripts in Markdown").

/** Caption deliveries and the label a writer types for each. */
const CAPTION_LABELS = /* @__PURE__ */ Object.freeze({
  night_book: "NIGHT BOOK", minutes: "MINUTES", narrator_caption: "NARRATOR", memo: "MEMO", sticky_note: "STICKY NOTE", overheard: "OVERHEARD",
});
/** Beat kinds written with a label of their own instead of a speaker. */
const KIND_LABELS = /* @__PURE__ */ Object.freeze({ action: "ACTION", cut: "CUT", illustration: "ILLUSTRATION", caption: "CAPTION" });
/** Run effects an option may write in short form (`xp +3`); anything else is written `effect { ...json }`. */
const NUMERIC = /* @__PURE__ */ Object.freeze(["xp", "receipts", "hp", "maxHp", "focus"]);
/** Scene fields with a line of their own; any other scene field is written `META <field>: <json>`. */
const SCENE_LINES = /* @__PURE__ */ Object.freeze(["backdrop", "cast", "legacyIds", "beats", "variants"]);

const DELIVERY_OF_LABEL = new Map(Object.entries(CAPTION_LABELS).map(([delivery, label]) => [label, delivery]));
const KIND_OF_LABEL = new Map(Object.entries(KIND_LABELS).map(([kind, label]) => [label, kind]));

// ---------- Attributes: `{key value; key value}` ----------

/** The text between a `{` at `start` and its matching `}` (braces inside JSON values nest), and where it ends. */
function braced(text, start) {
  let depth = 0;
  let quoted = false;
  for (let at = start; at < text.length; at += 1) {
    const char = text[at];
    if (quoted) { if (char === "\\") at += 1; else if (char === "\"") quoted = false; continue; }
    if (char === "\"") quoted = true;
    else if (char === "{") depth += 1;
    else if (char === "}" && (depth -= 1) === 0) return { inner: text.slice(start + 1, at), end: at + 1 };
  }
  return null;
}

/** Splits `a b; c {"d": 1}` at the semicolons that are not inside JSON. */
function splitAttrs(inner) {
  const parts = [];
  let depth = 0;
  let quoted = false;
  let from = 0;
  for (let at = 0; at < inner.length; at += 1) {
    const char = inner[at];
    if (quoted) { if (char === "\\") at += 1; else if (char === "\"") quoted = false; continue; }
    if (char === "\"") quoted = true;
    else if (char === "{" || char === "[") depth += 1;
    else if (char === "}" || char === "]") depth -= 1;
    else if (char === ";" && !depth) { parts.push(inner.slice(from, at)); from = at + 1; }
  }
  parts.push(inner.slice(from));
  return parts.map((part) => part.trim()).filter(Boolean).map((part) => {
    const space = part.search(/\s/);
    return space < 0 ? [part, ""] : [part.slice(0, space), part.slice(space + 1).trim()];
  });
}

/** A value: JSON when it parses as an object, array, number, true or false, else the bare word. */
function valueOf(raw) {
  if (/^[[{"]|^-?\d|^(true|false|null)$/.test(raw)) { try { return JSON.parse(raw); } catch { /* a bare word that starts like JSON */ } }
  return raw;
}
// A bare word is written unquoted only when it parses back as the same string, so render then parse round-trips.
const written = (value) => (typeof value === "string" && value && !/[;{}\s]/.test(value) && valueOf(value) === value ? value : JSON.stringify(value));

/** A condition: a bare flag is `{ flag }`, anything else is JSON. */
const conditionOf = (raw) => { const value = valueOf(raw); return typeof value === "string" ? { flag: value } : value; };
const writtenCondition = (condition) => (Object.keys(condition).length === 1 && typeof condition.flag === "string" && written(condition.flag) === condition.flag ? condition.flag : JSON.stringify(condition));

function effectOf(key, raw) {
  if (key === "flag") return { kind: "flag.set", flag: raw };
  if (NUMERIC.includes(key)) return { kind: key, amount: Number(raw) };
  return valueOf(raw);
}
function writtenEffect(effect) {
  const keys = Object.keys(effect).sort().join(",");
  if (effect.kind === "flag.set" && keys === "flag,kind" && written(effect.flag) === effect.flag) return `flag ${effect.flag}`;
  if (NUMERIC.includes(effect.kind) && keys === "amount,kind" && Number.isFinite(effect.amount)) return `${effect.kind} ${effect.amount > 0 ? "+" : ""}${effect.amount}`;
  return `effect ${JSON.stringify(effect)}`;
}

const attrsText = (pairs) => (pairs.length ? ` {${pairs.join("; ")}}` : "");

/** A beat's or an option's extra fields as attributes (`when` a condition, the rest as values). */
function extraAttrs(entry, skip) {
  return Object.entries(entry).filter(([key]) => !skip.includes(key)).map(([key, value]) => (key === "when" ? `when ${writtenCondition(value)}` : `${key} ${written(value)}`));
}
function applyAttr(target, key, raw) {
  target[key] = key === "when" ? conditionOf(raw) : valueOf(raw);
}

// ---------- Parse ----------

/** Splits `HEAD [stage] {attrs}: text` into its parts; null when the line has no head. */
function headed(line) {
  // JSON inside `{attrs}` has colons of its own, so the head ends at the first colon outside braces.
  const colon = (() => {
    let at = 0;
    while (at < line.length) {
      if (line[at] === "{") { const block = braced(line, at); if (!block) return -1; at = block.end; continue; }
      if (line[at] === ":") return at;
      at += 1;
    }
    return -1;
  })();
  if (colon <= 0) return null;
  let head = line.slice(0, colon).trim();
  let attrs = [];
  const brace = head.indexOf("{");
  if (brace >= 0) { const block = braced(head, brace); attrs = block ? splitAttrs(block.inner) : []; head = head.slice(0, brace).trim(); }
  let stage = null;
  const bracket = head.match(/^(.*?)\s*\[([^\]]*)\]$/);
  if (bracket) { head = bracket[1].trim(); stage = bracket[2].split(",").map((part) => part.trim()); }
  return { head, stage, attrs, text: line.slice(colon + 1).trim() };
}

/** Text that may end in `{attrs}`: the text before them, and the attributes (empty when there are none). */
function trailingAttrs(text) {
  // Only a brace block that ends the line is attributes, so braces in a line's own words stay text.
  for (let at = text.indexOf("{"); at >= 0; at = text.indexOf("{", at + 1)) {
    const block = braced(text, at);
    if (block && !text.slice(block.end).trim()) return { before: text.slice(0, at).trim(), attrs: splitAttrs(block.inner) };
  }
  return { before: text.trim(), attrs: [] };
}

/** An option line `- label {attrs}`: its label, effects in order, and its other fields. */
function optionOf(text) {
  const { before, attrs } = trailingAttrs(text);
  const option = { label: before };
  // Effects keep the order they are written in: a run applies an option's effects one after another.
  const effects = [];
  for (const [key, raw] of attrs) {
    if (key === "flag" || NUMERIC.includes(key) || key === "effect") effects.push(effectOf(key, raw));
    else applyAttr(option, key, raw);
  }
  if (effects.length) option.effects = effects;
  return orderOption(option);
}
/** An option's fields in the order a hand-written JSON script puts them. */
const orderOption = ({ label, effects, ...rest }) => ({ label, ...(effects ? { effects } : {}), ...rest });

// A long line is a warning, not a problem: it plays as continuation beats (story-package-guide, 140 characters).
/**
 * Parses a Markdown script into `{ script, problems, warnings }`. `resolve(name)` maps a speaker's name to its id, or
 * returns `{ error }`; ids are given beat by beat (`b1`, `b2`, ...) unless a beat writes its own `{id ...}`.
 */
export function parseScriptMd(text, { resolve = (name) => name, lineLimit = 140 } = {}) {
  const scenes = {};
  const problems = [];
  const warnings = [];
  let scene = null;
  let choice = null;
  const speakerId = (name, lineNo) => {
    const found = resolve(name);
    if (found && typeof found === "object") { problems.push(`line ${lineNo}: ${found.error}`); return name; }
    return found;
  };
  const pushBeat = (beat, lineNo) => {
    if (!scene) { problems.push(`line ${lineNo}: a beat before any "# <scene id>" heading.`); return; }
    scene.beats ??= [];
    const id = beat.id ?? `b${scene.beats.length + 1}`;
    delete beat.id;
    scene.beats.push({ id, ...beat });
    if (typeof beat.text === "string" && beat.text.length > lineLimit) warnings.push(`line ${lineNo}: ${beat.text.length} characters; it plays as continuation beats (limit ${lineLimit}).`);
  };
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  lines.forEach((raw, index) => {
    const lineNo = index + 1;
    const line = raw.trim();
    if (!line || line.startsWith("<!--") || line.startsWith("//")) return;
    if (/^#\s/.test(line)) {
      const [, id, backdrop] = line.match(/^#\s+(\S+)(?:\s+@\s+(\S+))?\s*$/) ?? [];
      if (!id) { problems.push(`line ${lineNo}: a scene heading is "# <scene id> @ <backdrop>".`); return; }
      if (scenes[id]) problems.push(`line ${lineNo}: the scene "${id}" is written twice.`);
      scene = backdrop ? { backdrop } : {};
      scenes[id] = scene;
      choice = null;
      return;
    }
    if (choice && /^-\s/.test(line)) { choice.options.push(optionOf(line.slice(2))); return; }
    choice = null;
    if (line.startsWith("?")) {
      const { before, attrs } = trailingAttrs(line.slice(1));
      const beat = { kind: "choice", prompt: before };
      for (const [key, raw] of attrs) applyAttr(beat, key, raw);
      beat.options = [];
      pushBeat(beat, lineNo);
      choice = scene?.beats?.at(-1) ?? null;
      return;
    }
    const parsed = headed(line);
    if (!parsed) { problems.push(`line ${lineNo}: "${line.slice(0, 40)}" is not a beat. Write "NAME: text", a label such as "NIGHT BOOK: text", or "? prompt".`); return; }
    if (!scene) { problems.push(`line ${lineNo}: "${parsed.head}" comes before any "# <scene id>" heading.`); return; }
    const head = parsed.head.toUpperCase();
    if (head === "CAST") {
      scene.cast = parsed.text.split(",").map((part) => part.trim()).filter(Boolean).map((part) => {
        const [, name, side] = part.match(/^(.*?)\s*(?:\((left|right)\))?$/);
        return { id: speakerId(name, lineNo), ...(side ? { side } : {}) };
      });
      return;
    }
    if (head === "LEGACY") { scene.legacyIds = parsed.text ? parsed.text.split(",").map((part) => part.trim()).filter(Boolean) : []; return; }
    if (head === "VARIANT") {
      const variant = {};
      for (const [key, raw] of parsed.attrs) applyAttr(variant, key, raw);
      variant.scene = parsed.text;
      scene.variants = [...(scene.variants ?? []), variant];
      return;
    }
    if (head.startsWith("META ")) { scene[parsed.head.slice(5).trim()] = valueOf(parsed.text); return; }
    const beat = {};
    if (DELIVERY_OF_LABEL.has(head)) Object.assign(beat, { kind: "caption", delivery: DELIVERY_OF_LABEL.get(head) });
    else if (KIND_OF_LABEL.has(head)) beat.kind = KIND_OF_LABEL.get(head);
    else Object.assign(beat, { kind: "line", speaker: speakerId(parsed.head, lineNo) });
    if (parsed.stage) { if (parsed.stage[0]) beat.pose = parsed.stage[0]; if (parsed.stage[1]) beat.expression = parsed.stage[1]; }
    for (const [key, raw] of parsed.attrs) applyAttr(beat, key, raw);
    // A cut or an illustration may have no words; every other beat keeps its text, even when it is empty.
    if (parsed.text || !["cut", "illustration"].includes(beat.kind)) beat.text = parsed.text;
    pushBeat(beat, lineNo);
  });
  for (const [id, entry] of Object.entries(scenes)) if (!entry.beats && !entry.variants) problems.push(`scene "${id}" has no beats.`);
  return { script: { scenes: Object.fromEntries(Object.entries(scenes).map(([id, entry]) => [id, orderScene(entry)])) }, problems, warnings };
}

/** A scene's fields in the order the importer writes them. */
const orderScene = ({ backdrop, legacyIds, cast, beats, variants, ...rest }) => ({
  ...(backdrop !== undefined ? { backdrop } : {}), ...(legacyIds ? { legacyIds } : {}), ...(cast ? { cast } : {}), ...(beats ? { beats } : {}), ...(variants ? { variants } : {}), ...rest,
});

// ---------- Render ----------

/** A beat's head: its speaker's name or its label, with `[pose, expression]` for a line. */
function beatHead(beat, nameOf) {
  if (beat.kind === "line") {
    const stage = beat.pose || beat.expression ? ` [${beat.pose ?? ""}${beat.expression ? `, ${beat.expression}` : ""}]` : "";
    return `${nameOf(beat.speaker)}${stage}`;
  }
  if (beat.kind === "caption" && CAPTION_LABELS[beat.delivery]) return CAPTION_LABELS[beat.delivery];
  return KIND_LABELS[beat.kind] ?? beat.kind.toUpperCase();
}
const HEAD_FIELDS = { line: ["kind", "speaker", "pose", "expression", "text"], caption: ["kind", "delivery", "text"] };

/**
 * Writes a script JSON as Markdown. `nameOf(id)` is the name to print for a speaker (a package alias reads best); a
 * beat whose id is not its place (`b3` third) keeps it as `{id ...}`, so the Markdown parses back to the same JSON.
 */
export function renderScriptMd(script, { nameOf = (id) => id } = {}) {
  const out = [];
  for (const [id, scene] of Object.entries(script.scenes ?? {})) {
    if (out.length) out.push("");
    out.push(`# ${id}${scene.backdrop !== undefined ? ` @ ${scene.backdrop}` : ""}`);
    if (scene.cast) out.push(`CAST: ${scene.cast.map((member) => `${nameOf(member.id)}${member.side ? ` (${member.side})` : ""}`).join(", ")}`);
    if (scene.legacyIds) out.push(`LEGACY: ${scene.legacyIds.join(", ")}`);
    for (const [key, value] of Object.entries(scene)) if (!SCENE_LINES.includes(key)) out.push(`META ${key}: ${JSON.stringify(value)}`);
    for (const variant of scene.variants ?? []) out.push(`VARIANT${attrsText(extraAttrs(variant, ["scene"]))}: ${variant.scene}`);
    (scene.beats ?? []).forEach((beat, index) => {
      const own = beat.id === `b${index + 1}` ? [] : [`id ${written(beat.id)}`];
      if (beat.kind === "choice") {
        out.push(`? ${beat.prompt}${attrsText([...own, ...extraAttrs(beat, ["id", "kind", "prompt", "options"])])}`);
        for (const option of beat.options ?? []) out.push(`  - ${option.label}${attrsText([...(option.effects ?? []).map(writtenEffect), ...extraAttrs(option, ["label", "effects"])])}`);
        return;
      }
      const skip = ["id", ...(HEAD_FIELDS[beat.kind] ?? ["kind", "text"])];
      // A caption whose delivery has no label keeps it as an attribute, as does any beat kind without a label.
      const extras = extraAttrs(beat, beat.kind === "caption" && !CAPTION_LABELS[beat.delivery] ? skip.filter((key) => key !== "delivery") : skip);
      if (!KIND_LABELS[beat.kind] && beat.kind !== "line") extras.unshift(`kind ${beat.kind}`);
      out.push(`${beatHead(beat, nameOf)}${attrsText([...own, ...extras])}:${beat.text ? ` ${beat.text}` : ""}`);
    });
  }
  return `${out.join("\n")}\n`;
}

/**
 * The name resolver the parser uses (framework §2.4): the package's aliases, then each speaker's aliases, then full
 * names (any case), then an id as written. An unknown name is an error naming the closest match.
 */
export function nameResolver({ aliases = {}, speakers = [], ids = [] }) {
  const table = new Map();
  for (const [alias, id] of Object.entries(aliases)) table.set(alias.toLowerCase(), id);
  for (const speaker of speakers) {
    for (const alias of speaker.aliases ?? []) if (!table.has(alias.toLowerCase())) table.set(alias.toLowerCase(), speaker.id);
    if (speaker.name && !table.has(speaker.name.toLowerCase())) table.set(speaker.name.toLowerCase(), speaker.id);
  }
  const known = new Set([...ids, ...speakers.map((speaker) => speaker.id), ...Object.values(aliases)]);
  return (name) => {
    if (known.has(name)) return name;
    const found = table.get(name.toLowerCase());
    if (found) return found;
    const options = [...table.keys()];
    const near = options.sort((a, b) => distance(a, name.toLowerCase()) - distance(b, name.toLowerCase()))[0];
    return { error: `"${name}" is not a speaker${near ? `. Did you mean "${near}"?` : "."}` };
  };
}

/** Edit distance (for "did you mean"). */
function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const saved = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = saved;
    }
  }
  return row[b.length];
}
