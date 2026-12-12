// Where a long card name may break on a narrow face. Presentation only: the name itself never changes, a soft hyphen
// (U+00AD) is invisible unless the line breaks there. Plain functions, so tests can run them without a browser.

const VOWEL = /[aeiouy]/i;
const LETTER = /[a-z]/i;
/** Consonant pairs that start a syllable together ("plate", "slide", "crate"), so a break never falls between them. */
const BLEND = /^(sc|st|sp|ch|th|sh|ph|ck|wh|qu|ng|gh|bl|br|cl|cr|fl|fr|gl|gr|pl|pr|sl|tr|sk|sm|sn|sw|tw|wr)$/i;
/** Long words only: a nine-letter word is the shortest that overflows a hand-size face's name line. */
const LONG_WORD = /[A-Za-z]{9,}/g;
const SOFT_HYPHEN = "­";

/** The index nearest the middle of a word where it reads best broken: before a consonant that opens the next syllable. */
function breakIndex(word: string): number {
  const middle = Math.floor(word.length / 2);
  const near = [0, 1, -1, 2, -2, 3, -3].map((step) => middle + step).filter((index) => index >= 3 && index <= word.length - 3);
  const isVowel = (index: number) => VOWEL.test(word[index] ?? "");
  const isConsonant = (index: number) => LETTER.test(word[index] ?? "") && !isVowel(index);
  const splits = (index: number) => !BLEND.test(word.slice(index - 1, index + 1));
  // "Manage-ment", "Board-room": the next part starts consonant then vowel, after a vowel or a splittable pair.
  const opensSyllable = (index: number) => isConsonant(index) && isVowel(index + 1) && (isVowel(index - 1) || (isConsonant(index - 1) && splits(index)));
  // "Chest-plate": between two consonants that do not belong together.
  const splitsCluster = (index: number) => isConsonant(index - 1) && isConsonant(index) && splits(index);
  return near.find(opensSyllable) ?? near.find(splitsCluster) ?? middle;
}

/** The name with a soft hyphen in each long word, so a narrow face breaks "Board-room", not "Boardroo-m". */
export function softBreak(name: string): string {
  return name.replace(LONG_WORD, (word) => {
    const at = breakIndex(word);
    return `${word.slice(0, at)}${SOFT_HYPHEN}${word.slice(at)}`;
  });
}
