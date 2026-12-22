// Home's faces, one of each (app-feel, owner review Dec 22: a veteran's first screen showed Gramma four times). Each
// picture slot names the faces it would like, best first, as image URLs; a slot takes the first one no earlier slot
// has shown, and repeats only when every face it names is already up. Pure, so Home's order decides and tests can read it.

/** The face each slot shows, in screen order, after `taken` (faces already above them). */
export function distinctFaces(slots: readonly (readonly (string | undefined)[])[], taken: readonly string[] = []): (string | undefined)[] {
  const shown = new Set(taken);
  return slots.map((wanted) => {
    const faces = wanted.filter((face): face is string => Boolean(face));
    const face = faces.find((candidate) => !shown.has(candidate)) ?? faces[0];
    if (face) shown.add(face);
    return face;
  });
}
