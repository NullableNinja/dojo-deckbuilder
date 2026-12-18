# Decisions: push/r1-route-smoke (PR #75)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| R1-1 | Test integrity: the route smoke walks Home and Cards as a player sees them | Push lane R1 (ChatGPT roadmap R1, owner brief Dec 17). scripts/probes/route-smoke.mjs timed out on Home and Cards at 390x844 in both themes because it looked for things a phone does not show: the words "Department Bulletin" as page text (the phone files the Bulletin in the "Around the dojo" folder, under the one-time reprint sheet) and six `.sp-tile` (the phone opens the Card Library in List view). Home now closes the reprint sheet with its own Got it button, then needs one region named Department Bulletin with a notice a trial tap can reach; a new "Home, wide" case (1360x900) keeps the wide Bulletin column checked. Cards needs List chosen with 6+ rows, a search for "zz-no-such-card-zz" that lists none and says "No cards match.", then Cards chosen with 6+ tiles. Six cards is one phone screen. No app code changed, no timeout raised; failures name what is missing instead of a bare timeout. | Claude (push lane R1) | Done |
