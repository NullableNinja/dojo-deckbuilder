# Decisions: push/gold-stars-track (Gold Stars: each fighter's Personnel Track)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push. The design is
docs/design/gold-stars-fighter-track.md; its numbers come from scripts/probes/fighter-track-probe.mjs.

| ID | Decision | Why |
| --- | --- | --- |
| GS-1 | No printed stat points on the track | Measured on 600 paired seeds: +1 ATK is +34.7 win-rate points, +1 DEF +33.2, +1 Speed +20.8, +5 HP +12.0; a fighter that strong never meets a fair fight against the computer. |
| GS-2 | Ten levels per fighter: four that play (Conditioning +1 HP, a Specialty, Promotion's Signature Move, Conditioning II +1 HP) and six looks | It keeps the owner's shape (HP, then Attack, Defense or Speed, a promotion with a special move, a skin, something cool, more after) inside the measured limits. |
| GS-3 | Each perk at most 3.5 points (unchanged); the whole track at most 12.5 (measured +10.3 to +12.3) | The probe's average 47.8% fighter ends at about 60%, the top of the 40-60% band. |
| GS-4 | Prices 1-2 Gold Stars a level (13 for the track); levels 3, 5 and 8 need the fighter's Bronze, Silver and Gold Mastery seals | A track grows with the matches played as that fighter, not only with Gold Stars. |
| GS-5 | The Specialty can be changed free between matches; a filed level can be returned only in the visit it was filed | The same rule the Field Commendation's option and the Workshop's spends had. |
| GS-6 | The Field Commendation is retired; its spends refund on read; Second Wind and Fast-tracked leave the track | Saves can break (owner); one system per idea; the four levels that play fill the power budget. |
| GS-7 | Generic engine vocabulary only (`seatUpgrades[].track`, triggers, conditions, actions, `openingSpeed`), each requested perk claiming a level of its own | Canonical JSON and generic resolvers; never a card or fighter ID; a table cannot carry more than the track prints (Codex on #116). |
| GS-8 | Shown on the Personnel File's Record tab and on the Forge's Upgrade a fighter screen | The owner asked for Personnel Files; one panel serves both, phone first, light and dark. |
| GS-9 | Decided by the lead (Dec 18): Story Mode's Gold Stars are earmarked for the fighter whose case paid them, spent on that fighter's track first; the level-up grants stay as they are | You master the fighters you actually play; Story's Act I (PR #111) pays 8 a case and 6 an arc, 14 per fighter. Filed by a small writer (app/forge/story-stars.ts) so Story's pages never load the card databases. |
| GS-10 | Decided by the lead (Dec 18): the whole-track ceiling stays at +12.5 points | Measured +10.3 to +12.3; revisit only with the design study. |
| GS-11 | The Card Library (#cards) gets a "Card Forge" link with a brass Gold Star count beside Pack Counter, shown only when there are Gold Stars to spend | Design study W1-21 part 2, as the lead specified it (the CARDS tab's landing page); #cards had no Forge entry, so the link is new, sized and styled like the CARDS tab's pack count (W1-26): calm lasting state, never the ember dot. |
| GS-12 | Study (no build yet): present the Personnel Track as five ranks of two levels, Temp → Associate → Specialist → Manager → Partner (New Hire before), recommending Option B (one seal per rank: level 8, a look, asks for Silver instead of Gold) | docs/design/fighter-ranks-study.md; no power, price or reward-door change; waiting on the lead's pick before building. |
