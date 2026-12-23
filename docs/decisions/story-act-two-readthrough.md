# Act II read-through (S3, December 2026)

Act II was played as a player on Auto, through the real Story engine and the saga store's receipts (`startRun` → `step`/`autoAction` → `finishRun`), from an empty saga along the docket. In canon order that is Act I, then the key line (Davey, C-07, the Rebooter, Clip), then the five side cases (Bobby, the squirrels, Broski, Knuckleton, Karatesaurus). Every script was also read end to end in that order. The ranked findings are below. Items marked **fixed** are in this PR; the rest are for the lead or owner.

## What the run showed

| Case | Result | World flag set | Hand-off | Acts opened |
|---|---|---|---|---|
| Karen (Act I's last) | won | `bobby-filed-in-his-words` | Davey | II, 6 live cases |
| Davey | won | `davey-spoke-for-himself` | C-07 | — |
| C-07 | won | `c07-holds-its-stop` | the Rebooter | — |
| the Rebooter | won | `rebooter-saved-friends` | Clip | — |
| Clip | won | `clip-asked-first` | Bobby | III, coming soon (the act page shows) |
| Bobby | won | `bobby-chose-student` | — | — |
| the squirrels | won | `squirrels-signed-three` | — | — |
| Broski | won | `broski-asked-first` | — | — |
| Knuckleton | won | `knuckleton-kept-contract` | — | — |
| Karatesaurus | won | `karatesaurus-extra-dinosaur` | — | — |

The docket then reads "Act III: coming soon". Every callback that reads a world flag fires on this line:
- C-07 reads Davey's flag;
- the Rebooter reads C-07's;
- Clip reads the Rebooter's;
- Bobby reads Karen's Act I choice.

## Ranked findings

| # | Finding | Severity | Status |
|---|---|---|---|
| RT2-1 | **Opponents met before their introduction in the key line.** Davey, C-07, the Rebooter and Clip fielded the squirrels (a side case, never introduced on the key line) as fights and Carbons. Davey's elite was C-07, who is only met in the next case. All four now use Act I's Carl in the squirrels' place, and Davey's elite is Bento. Bobby stays: Karen's Act I case introduces him. Sims after the change: 50%, 54%, 53% and 39%, unchanged. | continuity | **fixed** |
| RT2-2 | **Repeated event titles and one repeated gag across cases.** "Not a Coat Rack" was the same joke in Davey's and Bobby's cases; Bobby's is now "Not a Doorstop". Six titles were each used by two or three cases: The Register, Three Small Holes, FRONT OFFICE (three times), Quiet Night, The Junior Class and No Return Address. Each later one is retitled. "Just Reconciling" stays, as the Auditor's running gag. | polish | **fixed** |
| RT2-3 | **Gramma introduced herself in two side cases** (the squirrels' and Karatesaurus's), though players first meet her in Parry's Act I case. The first pass fixed only Karatesaurus's. On review, the squirrels' case now opens at her lesson as well, and Karen's "I'm Coach Karen." in Bobby's case (after her own Act I case) is reworded. Steve's in Knuckleton's case already reads "Steve again…" (#444). The new test `story-no-repeat-intros` fails any "I'm <Name>." from a fighter who spoke in a case the arc's gate requires first. | polish | **fixed** (and enforced) |
| RT2-4 | **The difficulty curve is flat.** Every Act II case is win 91–92% on Auto, with "student" fights. The board goals vary in kind but not in difficulty by order. In play order: Davey 50%, C-07 54%, the Rebooter 53%, Clip 39%, then the side cases at 55%, 37%, 49%, 35% and 40%. Nothing ramps from Act I into Act II, or inside it. | design | **for the lead:** raise the key line one difficulty step from C-07 on, or leave Act II flat and ramp from Act III |
| RT2-5 | **Act I's world flags have no Act II payoff.** `parry-let-steve-fall`, `carl-found-the-lapsed` and `agent-kept-the-white-belt` are set but never read in Act II. Steve appears in Broski's and Knuckleton's cases, where one line could answer Parry's choice; the white belt could be answered in Davey's "Field agent, one unit" beat. | callbacks | **for the lead:** small content follow-up, one line each, if wanted |
| RT2-6 | **The side cases have no hand-offs between them.** After Clip the docket walks them in package order with no teaser. It works, but each completion screen has no "next lead" line. | retention | **for the lead:** add `next` teasers between side cases (data only) |
| RT2-7 | **Side cases all open at once, right after Act I.** Bobby, the squirrels, Broski, Knuckleton and Karatesaurus can all be played before Davey, which is why each leans only on Act I (canon order 6). That is by design, but it means none can pay off a key-line reveal. | design note | as intended (S3-18 onwards). Broski's self-introduction stays in C-07's key case: play order can put either his side case or C-07 first, so the repeat-intro test follows the gates, not the saga list. |
| RT2-9 | **Exact lines reused across cases.** A script found three option labels repeated across live cases: "Note the time for the Board" (seven cases), "File it under no thank you" (two) and "Leave the light on for him" (two). Each later one is rewritten for its own case. The new test `story-no-reused-lines` fails any line of six or more words that appears in two live cases. | polish | **fixed** (and enforced) |
| RT2-8 | **The scratch generators are no longer the source.** The read-through fixes were applied to the JSON directly. The scratch case generators (outside the repo) are stale and must not be re-run over these chapters. | process | noted |

## RT2-10. Template beats are written per case

The Auditor, refusal, policy and visitor beats (c08, c13, c16, c17) had grown a shared template ("I'd love someone to tell me…", "won't say more. Not yet.", "Policy: one…", "would like a word… has brought"). C-07 keeps the originals, as the first case to use them; Hollow, Clip, Bobby, the squirrels and Broski now say it their own way. The line-reuse test watches those phrases by name, so a later case can't slip back into the template; "Just reconciling!" stays the Auditor's house refrain.

## RT2-11. The coat-on-a-figure gag, retired

Three cases had leaned on a coat hung on a still figure. Bobby's case keeps its doorstop event but now offers "Bring a real doorstop", and its lap-2 hazard reads "Someone leaves a lost-and-found sign on Bobby". C-07's "A Lab Coat, Unattended" is now "A Clipboard, Unattended", on the heat-trial bench.

## RT2-12. The key line's rosters on the Auto floors

RT2-1 put Carl in place of the squirrels as a routine opponent in Act II's key cases, for canon. #493 had replaced Bobby with Steve in the same four chapters (AF-2, `docs/decisions/story-auto-floors.md`). Here both apply:
- The fights and Carbons in Davey's, C-07's, the Rebooter's and Clip's cases are **Steve and Carl**, both from Act I.
- `opponentHp` is 14, and the Rebooter's boss is at 22, as in AF-2.

On the floor check, all four chapters pass with every run won. Under the boss ceiling (90–97%, S3-28b), C-07's boss Broski is at 26 HP (96%, was 87%) and the Rebooter's boss C-07 at 14 (92%, was 85%). Davey's and Clip's bosses already sat at 95%. C-07's elite, Sister Cinder, a Boss Blitz encounter, stays at 100%: neither `opponentHp` nor `difficultySteps` reaches a Boss Blitz elite, so the elite ceiling there needs an engine lever. `--shrink` removed seven known cells. When #493 reaches this branch, its four `chapter.json` files resolve to this version: Carl, not the squirrels.

## Not found
The read-through found none of these:
- a name or prop introduced twice with different facts;
- a contradiction between cases;
- a later-order name in a side case (the all-files grep, torn pages included);
- a junior used as a Carbon or sparring target;
- a narrator line resolving a reveal.
