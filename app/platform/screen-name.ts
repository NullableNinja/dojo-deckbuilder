// Screen names that players type (docs/accounts-plan.md, "Agent names"). Framework-free, so Node tests it.
//
// A name is cleaned first (invisible characters dropped, look-alike letters from other alphabets folded to Latin,
// spaces collapsed), then checked: 3 to 24 characters; Latin letters (accents welcome), digits, spaces and . - ' _;
// starting and ending with a letter or digit, symbols never side by side (except "Dr. Ink"); and no blocked or reserved word, found
// through the folding in `moderationKey` (accents removed, digits read as letters, stretched letters, spaced-out
// letters). The word lists are data: content/agent-names.json, "moderation". Like any word filter it errs both ways
// now and then ("Scunthorpe"): it is the first line of defence, not the last.
//
// Names are always shown as plain text (React text nodes), never as HTML; the character rule keeps < > & " out anyway.
import namesJson from "../../content/agent-names.json" with { type: "json" };

const SCREEN_NAME_MIN = 3;
export const SCREEN_NAME_MAX = 24;
/**
 * The letters a name may use: Latin, with accents, without × and ÷. The profile table in docs/supabase-setup.md checks
 * the same class (tests/platform/agent-names.test.mjs keeps the two in step).
 */
export const NAME_LETTERS = "A-Za-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u024F\\u1E00-\\u1EFF";
const LETTER_OR_DIGIT = `[${NAME_LETTERS}0-9]`;
const ALLOWED = new RegExp(`^[${NAME_LETTERS}0-9 '._-]*$`, "u");
/** Starts and ends with a letter or digit; a symbol is followed by one (a period may take a space first: "Dr. Ink"). */
const SHAPE = new RegExp(`^${LETTER_OR_DIGIT}(?:${LETTER_OR_DIGIT}|[ '._-](?=${LETTER_OR_DIGIT})|\\. (?=${LETTER_OR_DIGIT}))*$`, "u");
const HAS_LETTER = new RegExp(`[${NAME_LETTERS}]`, "u");

type Moderation = {
  blockedRoots: string[]; blockedWords: string[]; blockedNumbers: string[];
  reservedWords: string[]; reservedRoots: string[]; reservedNames: string[];
};
export const MODERATION: Moderation = (namesJson as { moderation: Moderation }).moderation;

// ---------- Cleaning ----------

/** Letters from other alphabets that look like Latin ones, and Latin small capitals (NFKC folds the rest). */
const LOOK_ALIKES: Record<string, string> = {
  // Cyrillic
  "а": "a", "в": "b", "е": "e", "ё": "e", "і": "i", "ї": "i", "ј": "j", "к": "k", "м": "m", "н": "h", "о": "o", "р": "p",
  "с": "c", "т": "t", "у": "y", "х": "x", "ѕ": "s", "ԁ": "d", "ӏ": "l", "ԛ": "q", "ԝ": "w", "ь": "b",
  "А": "A", "В": "B", "Е": "E", "Ё": "E", "І": "I", "Ї": "I", "Ј": "J", "К": "K", "М": "M", "Н": "H", "О": "O",
  "Р": "P", "С": "C", "Т": "T", "У": "Y", "Х": "X", "Ѕ": "S", "Ԁ": "D", "Ӏ": "I", "Ԛ": "Q", "Ԝ": "W",
  // Greek
  "α": "a", "β": "b", "γ": "y", "ε": "e", "ι": "i", "κ": "k", "ν": "v", "ο": "o", "ρ": "p", "τ": "t", "υ": "u",
  "χ": "x", "ω": "w", "Α": "A", "Β": "B", "Ε": "E", "Ζ": "Z", "Η": "H", "Ι": "I", "Κ": "K", "Μ": "M", "Ν": "N",
  "Ο": "O", "Ρ": "P", "Τ": "T", "Υ": "Y", "Χ": "X",
  // Latin look-alikes and small capitals
  "ı": "i", "ȷ": "j", "ǀ": "l", "ɑ": "a", "ɡ": "g", "ɩ": "i", "ʋ": "u",
  "ᴀ": "a", "ʙ": "b", "ᴄ": "c", "ᴅ": "d", "ᴇ": "e", "ꜰ": "f", "ɢ": "g", "ʜ": "h", "ɪ": "i", "ᴊ": "j", "ᴋ": "k",
  "ʟ": "l", "ᴍ": "m", "ɴ": "n", "ᴏ": "o", "ᴘ": "p", "ʀ": "r", "ꜱ": "s", "ᴛ": "t", "ᴜ": "u", "ᴠ": "v", "ᴡ": "w",
  "ʏ": "y", "ᴢ": "z",
  // Apostrophe look-alikes
  "‘": "'", "’": "'", "ʼ": "'", "ʹ": "'", "`": "'", "´": "'",
};
const LOOK_ALIKE_PATTERN = new RegExp(`[${Object.keys(LOOK_ALIKES).join("")}]`, "gu");
const INVISIBLE = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Zl}\p{Zp}]/gu;

/** Drop control and invisible characters (zero-width joiners, direction overrides) and collapse spaces. */
export const stripInvisible = (text: string) => text.replace(/\s+/gu, " ").replace(INVISIBLE, "").replace(/ {2,}/g, " ").trim();

/** The name as it would be filed: compatibility forms folded (fullwidth, maths letters), look-alikes made Latin. */
export const normalizeScreenName = (raw: string) => stripInvisible(raw.normalize("NFKC")).replace(LOOK_ALIKE_PATTERN, (letter) => LOOK_ALIKES[letter]).normalize("NFC");

// ---------- Moderation ----------

const DIGITS_AS_LETTERS: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "9": "g" };

/** Lower case, accents removed. */
const plainLower = (name: string) => normalizeScreenName(name).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
/** Lower case, accents removed, digits read as letters: the form the word lists are matched against. */
const moderationKey = (name: string) => plainLower(name).replace(/[013-9]/g, (digit) => DIGITS_AS_LETTERS[digit]);

/** The words of a name, with runs of single letters joined ("f u c k" reads as one word). */
export function moderationWords(name: string) {
  const words: string[] = [];
  let spelled = "";
  for (const word of moderationKey(name).split(/[^a-z0-9]+/).filter(Boolean)) {
    if (word.length === 1) { spelled += word; continue; }
    if (spelled) words.push(spelled);
    spelled = "";
    words.push(word);
  }
  if (spelled) words.push(spelled);
  return words;
}

const stretched = (root: string) => new RegExp(root.split("").map((letter) => `${letter}+`).join(""));
const BLOCKED_ROOTS = MODERATION.blockedRoots.map(stretched);
const BLOCKED_WORDS = new Set(MODERATION.blockedWords);
const BLOCKED_NUMBERS = new Set(MODERATION.blockedNumbers);
const RESERVED_WORDS = new Set(MODERATION.reservedWords);
const RESERVED_NAMES = new Set(MODERATION.reservedNames);

/** True for a number nobody is given or may use: in a name (a whole run of digits) or as the four-digit number. */
export const isBlockedNumber = (digits: string) => BLOCKED_NUMBERS.has(digits.replace(/^0+(?=\d)/, ""));

/** Why the word lists refuse a name: "blocked" (offensive), "reserved" (sounds official), or null. */
export function moderationProblem(name: string): "blocked" | "reserved" | null {
  const words = moderationWords(name);
  const digitRuns = normalizeScreenName(name).match(/\d+/g) ?? [];
  if (digitRuns.some(isBlockedNumber)) return "blocked";
  if (words.some((word) => BLOCKED_WORDS.has(word) || BLOCKED_ROOTS.some((root) => root.test(word)))) return "blocked";
  if (RESERVED_NAMES.has(words.join("")) || RESERVED_NAMES.has(plainLower(name).replace(/[^a-z0-9]/g, ""))) return "reserved";
  if (words.some((word) => RESERVED_WORDS.has(word) || MODERATION.reservedRoots.some((root) => word.startsWith(root) || word.endsWith(root)))) return "reserved";
  return null;
}

// ---------- The check ----------

type ScreenNameProblem = "too-short" | "too-long" | "characters" | "no-letter" | "shape" | "blocked" | "reserved";
export type ScreenNameCheck = { ok: true; name: string } | { ok: false; name: string; problem: ScreenNameProblem; message: string };

export const SCREEN_NAME_RULE = `${SCREEN_NAME_MIN} to ${SCREEN_NAME_MAX} characters: letters, numbers, spaces and . - ' _`;
const MESSAGES: Record<ScreenNameProblem, string> = {
  "too-short": `At least ${SCREEN_NAME_MIN} characters, please.`,
  "too-long": `${SCREEN_NAME_MAX} characters at most. The name badge is only so wide.`,
  characters: "Letters, numbers, spaces and . - ' _ only.",
  "no-letter": "Use at least one letter.",
  shape: "Start and end with a letter or number, and keep symbols apart.",
  blocked: "The Department cannot file that name. Try another.",
  reserved: "That name sounds like Department staff. Try another.",
};

function problemOf(name: string): ScreenNameProblem | null {
  const length = [...name].length;
  if (length < SCREEN_NAME_MIN) return "too-short";
  if (length > SCREEN_NAME_MAX) return "too-long";
  if (!ALLOWED.test(name)) return "characters";
  if (!HAS_LETTER.test(name)) return "no-letter";
  if (!SHAPE.test(name)) return "shape";
  return moderationProblem(name);
}

/** Clean a typed name and check it. `name` is the cleaned form, the one to store when `ok`. */
export function validateScreenName(raw: string): ScreenNameCheck {
  const name = normalizeScreenName(raw);
  const problem = problemOf(name);
  return problem ? { ok: false, name, problem, message: MESSAGES[problem] } : { ok: true, name };
}
