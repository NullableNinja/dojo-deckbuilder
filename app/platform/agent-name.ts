// Paper-Fu agent names (docs/accounts-plan.md, "Agent names"): "<adjective> <noun>" and a four-digit number, such as
// "Laminated Tiger #4821". About 180 x 180 word pairs times 9,999 numbers: hundreds of millions of handles.
// Framework-free and deterministic: the same seed always deals the same name and number.
//
// The words are data (content/agent-names.json). A pair that repeats a word stem ("Stamped Stamp"), is listed as
// awkward, runs past 24 characters, fails the screen-name check or hides a blocked word when run together is never
// dealt: the noun moves on to the next one.
// The number does not depend on the word lists, so adding words never changes anyone's number.
import namesJson from "../../content/agent-names.json" with { type: "json" };
import { isBlockedNumber, moderationProblem, validateScreenName } from "./screen-name.ts";
import { softFailure } from "./soft-failure.ts";

type AgentNameData = { adjectives: string[]; nouns: string[]; awkwardPairs: [string, string][] };
const DATA = namesJson as unknown as AgentNameData;
export const AGENT_ADJECTIVES: readonly string[] = DATA.adjectives;
export const AGENT_NOUNS: readonly string[] = DATA.nouns;
const AWKWARD = new Set(DATA.awkwardPairs.map(([adjective, noun]) => `${adjective} ${noun}`));

export const DISCRIMINATOR_MAX = 9999;
export type AgentHandle = { name: string; discriminator: number };

/** Mulberry32: a tiny seeded generator, enough to deal words (not for anything secret). */
function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

const sharesStem = (adjective: string, noun: string) => {
  const stem = Math.min(4, adjective.length, noun.length);
  return adjective.slice(0, stem).toLowerCase() === noun.slice(0, stem).toLowerCase();
};

/** True for a pair the generator never deals. */
export function isAwkwardPair(adjective: string, noun: string) {
  const name = `${adjective} ${noun}`;
  // Read run together too, so no blocked word hides across the space ("Carbon Eraser").
  return sharesStem(adjective, noun) || AWKWARD.has(name) || !validateScreenName(name).ok || moderationProblem(`${adjective}${noun}`) !== null;
}

/** The four-digit number of a seed: 1 to 9,999, never a blocked number (69, 420, ...). */
export function discriminatorFor(seed: number) {
  const random = seededRandom(seed);
  random(); random(); // the two word draws
  let number = 1 + Math.floor(random() * DISCRIMINATOR_MAX);
  while (isBlockedNumber(String(number))) number = number % DISCRIMINATOR_MAX + 1;
  return number;
}

/** The name and number a seed deals. */
export function agentNameFor(seed: number): AgentHandle {
  const random = seededRandom(seed);
  const adjective = AGENT_ADJECTIVES[Math.floor(random() * AGENT_ADJECTIVES.length)];
  const first = Math.floor(random() * AGENT_NOUNS.length);
  let noun = AGENT_NOUNS[first];
  for (let step = 1; isAwkwardPair(adjective, noun) && step < AGENT_NOUNS.length; step += 1) noun = AGENT_NOUNS[(first + step) % AGENT_NOUNS.length];
  return { name: `${adjective} ${noun}`, discriminator: discriminatorFor(seed) };
}

export const formatDiscriminator = (discriminator: number) => String(discriminator).padStart(4, "0");
/** "Laminated Tiger #4821". */
export const formatHandle = ({ name, discriminator }: AgentHandle) => `${name} #${formatDiscriminator(discriminator)}`;

/** A fresh 32-bit seed for a new profile or a re-roll. */
export function newAgentSeed(): number {
  try {
    return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
  } catch (error) {
    softFailure("agent-seed-crypto", error);
    return Math.floor(Math.random() * 2 ** 32);
  }
}

export const isAgentSeed = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < 2 ** 32;
