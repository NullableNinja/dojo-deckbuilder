// How the Field Test is described outside its own page (navigation, Play). Read from its configuration, so the copy
// cannot drift from the run again: six floors and one Spare Uniform today, whatever content/field-test.json says later.
import config from "../../content/field-test.json" with { type: "json" };

const NUMBER_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const words = (count: number) => NUMBER_WORDS[count] ?? String(count);
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const FIELD_TEST_FLOORS = config.floors.length;
const spares = Number((config as { spareUniforms?: number }).spareUniforms ?? 0);
const second = spares === 1 ? "a Spare Uniform gives you one second chance" : spares > 1 ? `${words(spares)} Spare Uniforms give you second chances` : "lose once and it's over";

/** One line for the navigation. */
export const fieldTestSummary = `A roguelite run: ${words(FIELD_TEST_FLOORS)} floors, a deck that carries, pick one of three.`;
/** The Play card's pitch. */
export const fieldTestPitch = `${capital(words(FIELD_TEST_FLOORS))} floors, one stop at a time: auto-battle or fight, pick one of three finds, beat each floor's boss; ${second}.`;
