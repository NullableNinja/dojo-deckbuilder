# Ten new ideas (backlog item 2)

Owner, Dec 12: "Look for similar games and concepts and come up with 10 new ideas and build me prototypes". Status: prototypes built, judged, waiting for the owner's pick. Nothing here is approved for the game.

- **Research:** `research.md` (68 mechanisms from about 35 games, by category). Things Paper-Fu already has were excluded.
- **Prototypes:** `ideas-lab.html` (dev only: `npm run dev`, then `/dojo-deckbuilder-v2/ideas-lab.html?idea=<id>&theme=light|dark&still=1`). Source in `app/ideas-lab/`; the ten ideas' copy is `app/ideas-lab/ideas.ts`. Every bout is a real seeded engine match on the Second Printing through `app/ideas-lab/engine-bouts.ts`. No engine, rules or canonical data changes, and the production build doesn't include the lab (vite builds `index.html` and `playground` only).
- **Gallery:** one self-contained HTML file with base64 WebP screenshots (2.65 MB), published as a private artifact. Screenshots aren't in the tree.

## Ranking

The overall rank is the sum of the two judges' ranks. Ties go to the cheaper build.

| Overall | Idea | Player | Designer (depth / fit / safety) | Size |
|---|---|---|---|---|
| 1 | Hiring Round: a draft, then fight until 3 wins or 2 losses | 1 (fun 8) | 2 (7/8/7) | M |
| 2 | Redo the Meeting: take over a finished bout from any turn | 4 (fun 7) | 1 (8/10/8) | S |
| 3 | Hit Your Numbers: quarterly damage quotas, with Perks that change how damage is counted | 3 (fun 7) | 4 (7/6/5) | M |
| 4 | Pay Grades: per-fighter levels, each adding one burden | 5 (fun 6) | 3 (6/10/9) | S |
| 5 | Temp Agency: async ghosts on Ladder floors | 2 (fun 7) | 6 (7/7/3) | L |
| 6 | Escalate to HR: double the stakes mid-bout | 8 (fun 5) | 5 (7/7/5) | M |
| 7 | Exit Interview: a "Former Employee" card from a lost run | 7 (fun 5) | 8 (6/4/4) | M |
| 8 | Lost & Found: a daily blind pick from a coworker's pack | 6 (fun 6) | 10 (3/8/8) | S |
| 9 | Office Pool: predict an engine-played bracket | 10 (fun 4) | 7 (5/9/9) | S |
| 10 | Department Rivalry: a two-side community meter | 9 (fun 4) | 9 (3/7/6) | M |

**Recommended top 3:** Hiring Round, Redo the Meeting, Hit Your Numbers. Pay Grades is a cheap follow-up.

- **Hiring Round:** both judges ranked it in their top two. It's a replayable new mode that removes the collection gate. Drafted cards enter through the existing position deck extras. Its bouts need the real mat.
- **Redo the Meeting:** a takeover is a save cut at decision N, with the player's seat made human. Ship it on the result screen and in Sensei's Review. A takeover pays nothing and counts toward nothing, because the player already knows the draws.
- **Hit Your Numbers:** before building, Perks must become a canonical scoring vocabulary in JSON (in the prototype they are React functions). Then test it on the live mat.

## What the judges found and what was fixed

Fixed in the lab:
- dark manila sheets failed contrast (2.8:1);
- focus dropped to the page after an action;
- card picks had aria-labels that hid the card's text;
- legal-move buttons were keyed by index;
- locked results were unreachable through disabled buttons;
- an alertdialog had no focus handling;
- a missing aria-controls;
- locked rows used opacity (2.6:1);
- the rivalry drew your own side in the "them" colour;
- slip glyphs were read aloud;
- Pay Grades was mostly HP padding (now two burdens are house rules);
- engine prompt wording was raw.

Left for a real build:
- a separate per-player seed for Lost & Found, so the shared tray isn't one answer key;
- a cap on Rivalry's "1 per damage" against farming;
- Escalate needs PvP to mean anything (against a bot, an HP rule decides the answer);
- Exit Interview has the weakest one-engine fit (it moves an effect onto another type) and an exploit surface;
- Temp Agency needs a cloud table, server-side deck validation and nameplate moderation.
