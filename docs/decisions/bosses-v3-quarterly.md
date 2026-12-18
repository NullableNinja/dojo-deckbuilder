# Decisions: bosses-v3/quarterly

Folded into docs/owner-decisions.md by the lead. IDs are left for the lead to assign.

| ID | Decision | Why |
| --- | --- | --- |
| — | The Quarterly Review moves to Bosses V3 behind the same switch as Boss Blitz (`content/bosses/v3/roster.json` `live`), and only in the Second Printing; off, it is today's Quick Duel unchanged. | One switch for the whole V3 stack; V3 deals only Second Printing cards. |
| — | On V3 the review is the week's Regional Manager raid: `agendaEncounter(week seed)`, the week's Equipment on the Boss seat (an engine position), the same for everyone that week. The reel still shows the week's fighter as the Manager. | docs/bosses-v3.md §5; the agenda and seed were built and tuned in steps 2–3. |
| — | A raid needs a team of three (the Boss game refuses fewer, and the tuning measured three). Your picked fighter leads; the first two fighters you own after it, in catalog order, back it up, topped up from the catalog. The page says "Backed by …". | The conservative default: no new picker on a page W2-08 just reworked. Whether players pick all three is a question for the owner. |
| — | A raid attempt saves its team with the attempt (`CoachedAttemptSave.team`). | A paused attempt resumes by replaying its calls; a bench rebuilt from a changed collection would deal a different bout. |
| — | No extra coaching call at each new agenda item yet. | Calls are capped at `coaching.calls` (4) and validated on read; agenda calls need that contract changed. Proposed for a follow-up. |
| — | Co-op Boss Blitz tuning is split out of this PR. | Measured: two teams of three clear every V3 stage 100% (Certified Auto, 10 seeds per encounter) at co-op HP 1.4×, 2×, 2.6× and 3.2× of solo; validation caps co-op HP at 400. HP is not the lever: co-op needs more Boss pressure (a rules design choice). |
| — | The module lives apart (`app/today/quarterly-raid.ts`), imported only by the review page. | `quarterly-review.ts` is imported by Home, Today and the shell; the V3 encounters stay out of those bundles. |
