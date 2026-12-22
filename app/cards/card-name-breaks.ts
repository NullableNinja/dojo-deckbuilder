// Where a long card name may break on a narrow face. Presentation only: the name itself never changes, a soft hyphen
// (U+00AD) is invisible unless the line breaks there. Plain functions, so tests can run them without a browser.
// Card names are set with text-wrap: balance, which takes any break it is offered to even out the lines (it would print
// "Spar-ring Headgear"), so a word is offered one only on faces where it overflows: docs/decisions/card-name-soft-hyphens.md
// (eight letters) and docs/decisions/card-name-nine-letter-breaks.md (nine).

const VOWEL = /[aeiouy]/i;
const LETTER = /[a-z]/i;
/** Consonant pairs that start a syllable together ("plate", "slide", "crate"), so a break never falls between them. */
const BLEND = /^(sc|st|sp|ch|th|sh|ph|ck|wh|qu|ng|gh|bl|br|cl|cr|fl|fr|gl|gr|pl|pr|sl|tr|sk|sm|sn|sw|tw|wr)$/i;
/** The pairs that open a syllable after a vowel ("Key-chain", "Sta-plers"); an s-pair splits there ("Cres-cent"). */
const OPENING_BLEND = /^(ch|th|sh|ph|wh|bl|br|cl|cr|fl|fr|gl|gr|pl|pr|tr)$/i;
/** Endings and beginnings a word reads well broken at ("Knock-ing", "Dis-count") when no syllable opens nearer. */
const SUFFIX = /^(ing|ment|ness|less|ful|tion|sion)$/i;
const PREFIX = /^(dis|mis|out|over|under|inter|trans)$/i;
const SOFT_HYPHEN = "­";

/** Whether `word` reads well broken before `index`. */
type BreakRule = (word: string, index: number) => boolean;

const isVowel = (word: string, index: number) => VOWEL.test(word[index] ?? "");
const isConsonant = (word: string, index: number) => LETTER.test(word[index] ?? "") && !isVowel(word, index);
const splits = (word: string, index: number) => !BLEND.test(word.slice(index - 1, index + 1));

/** "Manage-ment", "Board-room": the next part starts consonant then vowel, after a vowel or a splittable pair. */
const opensSyllable: BreakRule = (word, index) => isConsonant(word, index) && isVowel(word, index + 1)
  && (isVowel(word, index - 1) || (isConsonant(word, index - 1) && splits(word, index)));
/** "Chest-plate": between two consonants that do not belong together. */
const splitsCluster: BreakRule = (word, index) => isConsonant(word, index - 1) && isConsonant(word, index) && splits(word, index);
/** "Knock-ing", but "Recy-cling": a consonant then l before the ending sounds with it, so the ending does not take the l. */
const beforeSuffix: BreakRule = (word, index) => SUFFIX.test(word.slice(index)) && !(/l/i.test(word[index - 1] ?? "") && isConsonant(word, index - 2));
/** "Dis-count". */
const afterPrefix: BreakRule = (word, index) => PREFIX.test(word.slice(0, index));
/** "Key-chain", "Sta-plers": a vowel, then a pair that opens the next syllable. */
const opensWithBlend: BreakRule = (word, index) => isVowel(word, index - 1) && OPENING_BLEND.test(word.slice(index, index + 2)) && isVowel(word, index + 2);

/**
 * The words that break, and the rules tried in order before the middle. Nine letters and up break on every face, by the
 * syllable rules alone: a break moved there would re-balance names that fit today ("Breath-ing Drill"). Eight letters
 * overflow only faces under 90 px (card-face.css); with three letters kept on each side they have just three places to
 * break, so those faces add the affix and pair rules. On a face 101 to 139 px wide a nine-letter word fits its line, so
 * there only ten letters and up break ("Mandatory", not "Manda-tory").
 */
const EVERY_FACE = { longWord: /[A-Za-z]{9,}/g, rules: [opensSyllable, splitsCluster] };
const NARROW_FACE = { longWord: /[A-Za-z]{8,}/g, rules: [opensSyllable, splitsCluster, beforeSuffix, afterPrefix, opensWithBlend] };
const MIDDLE_FACE = { longWord: /[A-Za-z]{10,}/g, rules: EVERY_FACE.rules };
/** Longer names need every break they are offered to stay inside the three-line clamp on a middle face. */
const MIDDLE_FACE_LONGEST_NAME = 28;

/** The index nearest the middle of a word, three letters from either end, where the first rule that fits says it reads best broken. */
function breakIndex(word: string, rules: BreakRule[]): number {
  const middle = Math.floor(word.length / 2);
  const near = [0, 1, -1, 2, -2, 3, -3].map((step) => middle + step).filter((index) => index >= 3 && index <= word.length - 3);
  for (const rule of rules) {
    const index = near.find((candidate) => rule(word, candidate));
    if (index !== undefined) return index;
  }
  return middle;
}

function withSoftHyphens(name: string, { longWord, rules }: typeof EVERY_FACE): string {
  return name.replace(longWord, (word) => {
    const at = breakIndex(word, rules);
    return `${word.slice(0, at)}${SOFT_HYPHEN}${word.slice(at)}`;
  });
}

/** The name with a soft hyphen in each long word, so a narrow face breaks "Board-room", not "Boardroo-m". */
export const softBreak = (name: string): string => withSoftHyphens(name, EVERY_FACE);

/** The same for the narrowest faces, where eight-letter words break too: "Foot-work", not "Footwo-rk". */
export const narrowFaceSoftBreak = (name: string): string => withSoftHyphens(name, NARROW_FACE);

/** The same for faces 101 to 139 px wide, where a nine-letter word fits: only ten letters and up break, in a name of
 *  28 characters or fewer. A longer name keeps every break (`softBreak`). */
export const middleFaceSoftBreak = (name: string): string =>
  name.length > MIDDLE_FACE_LONGEST_NAME ? softBreak(name) : withSoftHyphens(name, MIDDLE_FACE);
