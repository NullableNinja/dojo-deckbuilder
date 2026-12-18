# Decisions: bosses-v3/modes

Folded into docs/owner-decisions.md by the lead. IDs are left for the lead to assign.

| ID | Decision | Why |
| --- | --- | --- |
| — | One data switch, `content/bosses/v3/roster.json` `live`, ships **off**: off, "Your ladder" and the Cases deal the original rules with no stamp; on, they deal revision 3 (a seeded random ladder; each Case's own three, HP-scaled). | The lead reviews the whole V3 stack before players meet it (Dec 18); a data flip after that review is the smallest switch, and off changes no save or replay. |
| — | The Preview tab deals Bosses V3 (Standard or Master, a seeded ladder you can redraw) and goes away once `live` is on; its old links then land on the ladder. | It is the existing "try the new Bosses" door, off the clock; V2's pilot ladders go with V2. |
| — | A V3 ladder's draw uses the match seed, which the launch carries. | A replay or resumed save then deals the same three Bosses. |
| — | The Play page reads only the switch (`app/play/boss-rules-switch.ts`); the V3 encounters load on demand when a live ladder is dealt. Cases and Preview, already lazy chunks, import them directly. | The encounter JSON and validator are ~37 KB raw; Play's first load should not carry them while the switch is off. |
| — | Mode labels say Boss Blitz ("Boss Blitz Cases" for the match label, the edition-policy label, Home's link, the result's back-link, a reminder, the Forge notes, the rules text; "Boss Blitz Setup" and "three-stage Boss Blitz ladder" in the rules). "Case File" stays as the in-world object ("Stage clears go on the Case File", "CASE CLOSED", "Department Case Files" on its own tab). | The owner: the mode is Boss Blitz everywhere; the case file is the fiction inside it, not another mode. |
| — | `#boss-blitz`, `#bosses` and `#boss-rush` land on `#play/boss-blitz` (a `/cases` after them is kept), rewritten in place with `replaceState`; search also finds "boss rush". | docs/bosses-v3.md §11: old and short names quietly open the right page, with no extra Back step. |
| — | `app/play/boss-rules-flag.ts`, its test and `yourLadderV2` are removed. | The V2 "Your ladder" flag is dead: V2 does not ship (the owner) and its deletion follows in its own PR. |
| — | With the switch on, a Case's briefing describes each Boss by its revision 3 summary (`caseBossRule`), as the Preview does; off, by its printed rule. | The briefing must describe the fight the Case deals (lead review of #224). |
| — | "Draw another ladder" always deals a different three Bosses (up to 12 seeds tried) and a polite status names the new draw. | One redraw in 27 repeated the ladder, and the swap was silent to a screen reader (lead review of #224). |
| — | If the V3 rules' code fails to load at Fight, the shared launch failure applies (reload on a new deploy, else a paper note). | A bare dynamic import left Fight doing nothing offline or after a deploy (lead review of #224). |
