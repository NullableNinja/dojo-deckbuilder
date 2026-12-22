// The equivalence digests play on the fixture roster (tests/fixtures/base-roster.mjs, decision 368): the 41 base
// fighters, whatever is dropped into content/additions/. Importing this module pins the generated card data the app
// runners read (app/data/cards.json, app/data/card-index.json and the shell's slice app/data/shell-card-index.json,
// which app/cards/card-index.ts's FIGHTER_CARDS reads) in place, so every roster derived from it (run-kit and
// forge-sparring FIGHTERS, FIGHTER_CARDS, clashData) is the base roster.
//
// Some of those rosters are copied when their module loads, so this must be the FIRST import of every
// tests/equivalence/*.test.mjs file (harness.mjs imports it too, for the record).
import cards from "../../app/data/cards.json" with { type: "json" };
import cardIndex from "../../app/data/card-index.json" with { type: "json" };
import shellCardIndex from "../../app/data/shell-card-index.json" with { type: "json" };
import { pinCards } from "../fixtures/base-roster.mjs";

pinCards(cards.cards);
pinCards(cardIndex.fighters);
pinCards(shellCardIndex.fighters);
