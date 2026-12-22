// A card face's name heading: soft hyphens where its long words may break (card-name-breaks.ts). A name with an
// eight-letter word is printed twice, and card-face.css shows the copy that breaks it only on the narrowest faces.
// Two whole copies, not a span around the word: a span splits the text into runs that render a fraction of a pixel apart.
// The hidden copy is display: none, so it is never read; aria-label gives the plain name, because Chromium keeps the
// soft hyphens in a name computed from the text.
import { narrowFaceSoftBreak, softBreak } from "./card-name-breaks.ts";

type CardNameHeadingProps = { name: string; className: string; long: boolean };

export function CardNameHeading({ name, className, long }: CardNameHeadingProps) {
  const everyFace = softBreak(name);
  const narrowFace = narrowFaceSoftBreak(name);
  return (
    <h3 className={className} data-long={long || undefined} aria-label={name}>
      {narrowFace === everyFace ? everyFace : <><span className="pf-name-wide">{everyFace}</span><span className="pf-name-narrow">{narrowFace}</span></>}
    </h3>
  );
}
