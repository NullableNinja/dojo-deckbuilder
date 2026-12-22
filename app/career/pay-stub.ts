// The Pay stub's switch and words (content/pay-stub.json, case study proposal 10). Tiny on purpose: the Field Agent card
// is on Home's first paint, so it reads only this; the lines themselves load when the stub is opened
// (app/career/pay-stub-lines.ts).
import stub from "../../content/pay-stub.json" with { type: "json" };

/** Whether the Pay stub is shown (off until the owner approves the names). */
export const payStubOn = () => stub.enabled === true;
/** The stub's own words: its title and the line under it. */
export const PAY_STUB_WORDS = { title: stub.title, lede: stub.lede };
