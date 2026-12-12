# Draft 7 — Dialogue coherence revision / integration handoff

## Scope and source

Reviewed V2 repository `NullableNinja/dojo-deckbuilder-v2` main; ref observed during review: `d26992526429c160bd4fbc7f348ac6e870231153`. Read its fighter dossiers, campaign scripts, narrative projection script, and banter/story runtime. The public Pages URL could not be loaded through web retrieval; this is not an end-to-end live gameplay test. The source edited here is the previously delivered Draft 6 `roster.json`; the repo's sample records matched it. The revision change log contains exact before/after values so maintainers can merge without silently discarding subsequent repository edits.

## What was revised

All 123 encounter introductions (41 fighters, 3 encounters each) received newly authored three-turn exchanges with an explicit reason to fight and a clear immediate goal. Selected post-match dialogue and stage directions were corrected for chronology, victory/defeat perspective, dangling references and narrative consequences. Selected relationship exchanges and standalone lines were corrected. Linked base dialogue was synchronized with its campaign beat. Existing IDs, relationships, campaign prerequisites, post-credit scenes, card links, art prompts, unlock conditions and schema version 6 are retained. No faction system or new combat rule is introduced. Terms like a test, stop signal, timed demonstration or ceremonial duel refer to the authored story, not a newly implemented combat rule; if a scene requires a literal mechanic beyond Quick Duel, adjust the story or seek product-owner approval instead of silently implementing it.

The entire corpus passed structural checks; this is not a claim that all 4,100 individual standalone lines were manually rewritten or that every joke is semantically certified. Editorial focus was the conversation and campaign layers. `Dialogue_Revision_Changes.json` is the authoritative edit ledger.

## Source integration (Claude / Codex)

1. Verify the assigned repository, branch and current HEAD. Work on a review branch. Do not replace newer lore or unrelated code.
2. Locate `redesign/reference-inputs/2026-12-02/personnel-v6/roster.json`. Run the included `tools/apply_dialogue_revision.py` against it with the edit ledger; it performs conflict detection, updates every identical copy of an edited record, and writes a separate revised roster. Resolve conflicts editorially; never force a mismatch.
3. Review the revised source diff and replace the assigned canonical source with the reviewed output. Run `node scripts/probes/project-living-dojo.mjs` in the game repository. That script reads the canonical roster and writes `app/data/living-dojo/{fighters,voices,index,archive}`. Do not hand-edit generated projections.
4. Apply the independent runtime change below. The data revision alone does not remove the selector's fallback behavior.
5. Run actual repo tests, including the banter, living-dojo and fighter-voices suites and a real browser session. Review at least one rivalry, one ally, one pair with no relationship, a mirror match, a junior matchup, a boss bout, a campaign victory and a retry. Check speaker attribution with fighters swapped left/right. Confirm save/reward/progression behavior is unchanged.

## Runtime coherence change (proposed; not applied to repository)

Relevant sources: `app/mat/banter.ts` (`selectPreMatch`), `app/mat/banter-runtime.ts` (`useFaceOffBanter`), `app/mat/face-off.tsx`, `app/mat/fighter-voices.ts`, `app/story-runner.tsx`, and `scripts/probes/project-living-dojo.mjs`.

Observed: `selectPreMatch` correctly chooses whole exact-pair authored conversations first. When no eligible conversation is chosen, it can independently select left and right lines. `face-off.tsx` displays these lines simultaneously, without identifying them as independently selected. On a reactive fallback, one fighter can refer to history while the other selects a disconnected taunt. On legacy named rivalries, returning lines in seat order can reverse the setup and reply. The legacy `faceOff` fallback also selects separate generic lines. A complete authored exchange is a different data type from a standalone statement.

Required behavior:

- If a complete authored conversation qualifies, play its turns in the stored order; bind speakers by ID, not by seat order. Do not append generic text. Apply existing audience, spoiler and cooldown restrictions.
- For a reactive fallback, show only the reactive speaker's statement. For a generic, targeted, first-meeting, rematch or boss-intro fallback, deterministically select one valid standalone remark. The other character may be silent. No randomly chosen second line presented as a response. A full dialogue exchange is only permitted when all its turns were authored together.
- Legacy named rivalries should play in their authored order (original production `fighters` + `lines` order), or be treated as separate standalone remarks; never reverse question/answer when seats are swapped. Honor junior-safe restrictions and do not expose adult legacy fallbacks in junior matches. Missing voice files must follow the same rules.
- Do not use `rivalry_exchange` reply fragments as independently selected pre-match lines unless a reviewer has explicitly identified them as valid standalone statements. Prefer `rivalry_intro`/`ally_intro` for targeted fallback.
- Winner and loser comments are independent result reactions, not a conversation. Show them as separate labeled reactions or choose one; if a post-match exchange is desired, author it as an atomic exchange with explicit outcome roles.
- Field Test uses legacy `voiceLine` for post-match quotes; keep them independent and label them as such. Audit future boss-specific and Field Test dialogue separately.
- Campaign scripts retain precedence. Never insert unrelated reactive or legacy quotes into the authored scene. Preserve stable record IDs, deterministic seed behavior and per-match persistence. If a match ends in a way that conflicts with the scripted scene (e.g. a points victory instead of a KO), do not narrate a specific outcome that did not occur; use the existing result facts or neutral wording.

Acceptance tests: authored conversation order is identical with swapped seats; targeted reply fragments never selected alone; reactive fallback has exactly one speaker; unconnected fighters never have a synthetic conversation; junior safety preserved; existing named rivalries do not reverse their intended setup/payoff; boss intro stays context-specific; mirror match does not use ambiguous duplicate speaker IDs; no campaign generic interruption; all IDs and save progress unchanged. Run the real test suite and report the results, not just a proposed test list.

## Remaining editorial work

A full manual read of every original standalone quote (4,100) and all reactive records (410), plus a playthrough of every campaign, remains necessary for a definitive release-quality signoff. Validate the narrative against actual events and the final roster. The user did not approve factions; optional visual storytelling remains low priority. Do not generate mandatory new artwork or modify gameplay rules as part of this dialogue fix.
