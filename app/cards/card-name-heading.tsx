// A card face's name heading: soft hyphens where its long words may break (card-name-breaks.ts). A name whose breaks
// differ by face width is printed in three copies, and card-face.css shows the one that fits the face: eight-letter
// breaks under 90 px, no nine-letter breaks from 101 to 139 px, main's breaks everywhere else. All three, even when two
// read the same, because each band hides the main copy and needs its own to show.
// Whole copies, not a span around the word: a span splits the text into runs that render a fraction of a pixel apart.
// The hidden copies are display: none, so they are never read; aria-label gives the plain name, because Chromium keeps
// the soft hyphens in a name computed from the text.
import { middleFaceSoftBreak, narrowFaceSoftBreak, softBreak } from "./card-name-breaks.ts";

type CardNameHeadingProps = { name: string; className: string; long: boolean };

export function CardNameHeading({ name, className, long }: CardNameHeadingProps) {
  const everyFace = softBreak(name);
  const copies = [
    { className: "pf-name-wide", text: everyFace },
    { className: "pf-name-narrow", text: narrowFaceSoftBreak(name) },
    { className: "pf-name-middle", text: middleFaceSoftBreak(name) },
  ];
  return (
    <h3 className={className} data-long={long || undefined} aria-label={name}>
      {copies.every((copy) => copy.text === everyFace) ? everyFace
        : copies.map((copy) => <span key={copy.className} className={copy.className}>{copy.text}</span>)}
    </h3>
  );
}
