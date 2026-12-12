// Speech lines that fit a phone's bubble (framework §2.4, SM2-243): a line, caption or stage direction longer than the
// bubble limit plays as continuation beats, split at sentence breaks (at word breaks only inside a sentence that is
// itself too long). The package loader applies it, so a writer's long line never breaks a screen. Pure.

/** The bubble limit in characters: a 360 px phone shows this much in one speech bubble. */
export const LINE_LIMIT = 140;

const BEAT_WITH_TEXT = new Set(["line", "caption", "action"]);

/** A text split into pieces of at most `limit` characters, at sentence breaks where it can. */
export function splitLine(text, limit = LINE_LIMIT) {
  if (text.length <= limit) return [text];
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g)?.map((part) => part.trim()).filter(Boolean) ?? [text];
  const pieces = [];
  let current = "";
  for (const sentence of sentences.flatMap((entry) => (entry.length <= limit ? [entry] : wordChunks(entry, limit)))) {
    if (current && `${current} ${sentence}`.length > limit) { pieces.push(current); current = sentence; } else current = current ? `${current} ${sentence}` : sentence;
  }
  if (current) pieces.push(current);
  return pieces;
}

function wordChunks(text, limit) {
  const chunks = [];
  let current = "";
  // A "word" longer than the bubble (a URL, a run of letters) is cut at the limit.
  const words = text.split(" ").flatMap((word) => (word.length <= limit ? [word] : word.match(new RegExp(`.{1,${limit}}`, "g"))));
  for (const word of words) {
    if (current && `${current} ${word}`.length > limit) { chunks.push(current); current = word; } else current = current ? `${current} ${word}` : word;
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * A scene's beats with every over-long text beat played as continuation beats: the same kind, speaker, pose and voice,
 * ids `<id>~2`, `<id>~3`, … and `continues: true` on each piece after the first.
 */
export function withContinuations(beats = [], limit = LINE_LIMIT) {
  return beats.flatMap((beat) => {
    if (!BEAT_WITH_TEXT.has(beat.kind) || typeof beat.text !== "string" || beat.text.length <= limit) return [beat];
    return splitLine(beat.text, limit).map((text, index) => (index === 0 ? { ...beat, text } : { ...beat, id: `${beat.id ?? "beat"}~${index + 1}`, text, continues: true }));
  });
}

/** A script with continuation beats in every scene (the scenes object is copied, never changed in place). */
export function scriptWithContinuations(script, limit = LINE_LIMIT) {
  const scenes = Object.fromEntries(Object.entries(script?.scenes ?? {}).map(([id, scene]) => [id, { ...scene, beats: withContinuations(scene.beats, limit) }]));
  return { ...script, scenes };
}
