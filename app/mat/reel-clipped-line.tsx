// A line of the reel that may be held to its lines (the beat's caption, the finish-it offer): when its words run past
// them, it gives way inside its names (the fighters', then the card played), so it still ends on its result
// ("… for 1", "take over?") and never mid-name (lead: the reel's caption follow-up). Presentation only: the words a
// screen reader is given stay whole.
import { useLayoutEffect, useRef } from "react";

/**
 * The drawn words of `text`, shortening the names in `give` (parts of it, in the order they give way) with "…" while
 * they overflow their line's box: each to its first word, then, while the line still runs over, to its first letter,
 * then to "…" alone. A line that cannot end on its result even so is marked `data-unfit` (the offer's line then keeps
 * its two lines).
 * `keep`: a name that is the result itself (the finish's winner): it never gives way past its first word (lead, #704).
 * `spoken`: also give a screen reader the whole words (a line read where it is; the offer's line is read elsewhere).
 */
export function ClippedLine({ text, give, keep = null, spoken = true }: { text: string; give: readonly string[]; keep?: string | null; spoken?: boolean }) {
  const drawnRef = useRef<HTMLSpanElement>(null);
  const parts = splitAtNames(text, give);
  const key = parts.map((part) => part.text).join("\u0000");
  useLayoutEffect(() => {
    const drawn = drawnRef.current, line = drawn?.parentElement;
    if (!drawn || !line || typeof ResizeObserver === "undefined") return;
    // In the order they give way, not the order they are drawn in.
    const names = [...drawn.querySelectorAll<HTMLElement>("[data-give]")].sort((a, b) => Number(a.dataset.give) - Number(b.dataset.give));
    if (!names.length) return;
    const whole = names.map((name) => name.textContent ?? "");
    const fit = (again = false) => {
      names.forEach((name, at) => { name.textContent = whole[at]; });
      if (!again) delete line.dataset.unfit;
      for (const least of [firstWord, firstLetter, () => ""]) names.forEach((name, at) => {
        const floor = name.dataset.keep !== undefined ? firstWord(whole[at]) : least(whole[at]);
        if (overflows(line)) name.textContent = longestFitting(whole[at], floor, (shown) => { name.textContent = shown; return !overflows(line); });
      });
      if (!overflows(line) || again) return;
      names.forEach((name, at) => { name.textContent = whole[at]; });
      // Marked, the line gets the room its stylesheet gives an unfit line (the offer unclamped, the finish a second
      // line), and is fitted once more in it.
      line.dataset.unfit = "";
      fit(true);
    };
    fit();
    // The line's box changes as its room does (the caption keeping to one line, the screen turning); its words don't.
    // An unfit line is left alone until its words change: let go of its lines, it would fit, and be held again.
    const resized = new ResizeObserver(() => { if (!("unfit" in line.dataset)) fit(); });
    resized.observe(line);
    return () => { resized.disconnect(); delete line.dataset.unfit; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    {spoken && <span className="sr-only">{text}</span>}
    <span key={key} ref={drawnRef} aria-hidden={spoken ? "true" : undefined}>
      {parts.map((part, at) => part.order === null ? part.text : <span key={at} data-give={part.order} data-keep={part.text === keep ? part.text : undefined}>{part.text}</span>)}
    </span>
  </>;
}

/** The text cut into its plain runs and the names that may give way, each name at its first place in the text, in
 *  `give`'s order (the order they give way). */
function splitAtNames(text: string, give: readonly string[]) {
  let parts: { text: string; order: number | null }[] = [{ text, order: null }];
  give.forEach((name, order) => {
    const at = name ? parts.findIndex((part) => part.order === null && part.text.includes(name)) : -1;
    if (at < 0) return;
    const plain = parts[at].text, start = plain.indexOf(name);
    const pieces = [{ text: plain.slice(0, start), order: null }, { text: name, order }, { text: plain.slice(start + name.length), order: null }];
    parts = [...parts.slice(0, at), ...pieces.filter((piece) => piece.text), ...parts.slice(at + 1)];
  });
  return parts;
}

const firstWord = (name: string) => name.match(/^\S+/)?.[0].replace(/[,.:;]$/, "") ?? "";
const firstLetter = (name: string) => name.slice(0, 1);

/** A box held to its lines (line-clamp) whose words need more. */
const overflows = (line: HTMLElement) => line.scrollHeight > line.clientHeight + 1;

/** The name whole if it fits, else the longest start of it (then "…") that does, keeping at least `least`. */
function longestFitting(name: string, least: string, fits: (shown: string) => boolean) {
  if (fits(name)) return name;
  // Never a comma or a space before the "…" ("Coupon Carl…", not "Coupon Carl,…").
  const cut = (length: number) => `${name.slice(0, length).replace(/[\s,.:;]+$/, "")}…`;
  let low = least.length, high = name.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (fits(cut(middle))) low = middle; else high = middle - 1;
  }
  return cut(low);
}
