// A card name as a face prints it: soft hyphens where its long words may break (card-name-breaks.ts). A name with an
// eight-letter word is printed twice, and card-face.css shows the copy that breaks it only on the narrowest faces.
// Two whole copies, not a span around the word: a span splits the text into runs that render a fraction of a pixel apart.
import { narrowFaceSoftBreak, softBreak } from "./card-name-breaks.ts";

export function CardNameText({ name }: { name: string }) {
  const everyFace = softBreak(name);
  const narrowFace = narrowFaceSoftBreak(name);
  if (narrowFace === everyFace) return <>{everyFace}</>;
  return <><span className="pf-name-wide">{everyFace}</span><span className="pf-name-narrow">{narrowFace}</span></>;
}
