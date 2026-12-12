# Individual projects and assignment prompts

## UNI-00 — Source reconciliation & canon approval

You own UNI-00 — Source reconciliation & canon approval.
Role: Tommy / ChatGPT. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Confirm current main commit, prior approved decisions, Card Crew origin and conflict policy.
Relevant files: source-briefing.txt; canon.json; prior/Continuity_Audit_v3.md
Dependencies: None; verify baseline.
Acceptance: All canon statuses traceable; no invented Card Crew material; founder signs proposed changes.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-01 — World backstory and terminology

You own UNI-01 — World backstory and terminology.
Role: ChatGPT. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Edit the eight-part backstory, distinguish Expo vs Carbon Copy, reconcile timeline and 17 activities.
Relevant files: expansion.json; content/rules.json; app/shell/companion-app.tsx
Dependencies: UNI-00.
Acceptance: Approved prose; original origin retained; Corporate Ladder terminology consistent; no mechanical edits.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-02 — Dialogue editorial recovery

You own UNI-02 — Dialogue editorial recovery.
Role: ChatGPT. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Review Draft 7 ledger, all base/reactive lines, all campaign outcomes and banter; read each exchange as actual conversation.
Relevant files: personnel/roster.json; personnel/Dialogue_Revision_Changes.json; personnel/Dialogue_Revision_Integration.md
Dependencies: None; verify baseline.
Acceptance: Stable IDs; outcome-specific dialogue; no unsupported event references; human review ledger and junior/delivery checks.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-03 — Dialogue runtime repair

You own UNI-03 — Dialogue runtime repair.
Role: Claude. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Apply approved text with conflict checks; project JSON; keep authored conversations atomic and independent taunts separate.
Relevant files: app/mat/banter.ts; app/mat/banter-runtime.ts; app/mat/face-off.tsx; scripts/probes/project-living-dojo.mjs
Dependencies: UNI-02.
Acceptance: Regression tests for both seats, mirror, fallback, boss, campaign, saves, cooldowns and junior safety; no unrelated replies.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-04 — Training curriculum and boss scripts

You own UNI-04 — Training curriculum and boss scripts.
Role: ChatGPT. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Complete Dummy/Alice/Bob/Formless dossiers and authored encounter/retry/certification beats; map current 18 kata IDs.
Relevant files: expansion.json training and kata fields; content/kata-problems.json
Dependencies: UNI-01.
Acceptance: Four distinct voices; each exam teaches its promised lesson; practice optional; exact training card rewards proposed separately.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.
Use the verified positionCards lists in kataLinks for card references. A puzzle position can include opponent cards and Bad Habit; do not treat these as a reward pool. Design and separately review a reward mapping.

---

## UNI-05 — Fundamentals and kata integration

You own UNI-05 — Fundamentals and kata integration.
Role: Claude. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Implement optional practice links, reusable exam runner and earned/retry state using shared engine.
Relevant files: app/learn/kata-page.tsx; app/learn/kata-progress.ts; app/story-runner.tsx; content/kata-problems.json; engine/positions.mjs
Dependencies: UNI-04.
Acceptance: All 18 puzzle links resolve; retry returns to correct lesson; no mandatory gate on Quick Duel; deterministic exams; no duplicate rewards.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.
Preserve existing Form 1–3 unlock behavior. Use stable kata IDs to expose recommended practice from the examiner dossier; never duplicate puzzles or change puzzle positions. Validate each positionCards reference against the catalog.

---

## UNI-06 — Card Library, Collection, Forge and training links

You own UNI-06 — Card Library, Collection, Forge and training links.
Role: Claude. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Make read-only library references and owned/loaned card views explicit; experimental Forge links use supported effects only.
Relevant files: app/cards/card-library.tsx; app/collection/collection.ts; app/forge/card-forge.ts; content/card-forge.json; content/packs.json
Dependencies: UNI-01, UNI-05.
Acceptance: Card IDs valid, no ownership mutation via Forge or Library; open-dojo loan preserved; mobile and both themes.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-07 — Card Crew recovery

You own UNI-07 — Card Crew recovery.
Role: ChatGPT / Tommy. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Find original Card Crew script and approved history; inventory original bosses/art and consequences.
Relevant files: prior archives; repo tree; source-briefing.txt
Dependencies: UNI-00.
Acceptance: Source-backed story map approved; no replacement story; identify natural links and unresolved chronology.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-08 — Five major campaign writing projects

You own UNI-08 — Five major campaign writing projects.
Role: ChatGPT. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Use one subproject per campaign; write four fights with real stakes, outcomes, callbacks, character cameos and distinct genres.
Relevant files: expansion.json campaigns; existing fighter dossiers
Dependencies: UNI-01, UNI-07.
Acceptance: 20 stages grounded in story; no contradiction with Card Crew or parallel personal campaigns; stable proposed encounter IDs.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-09 — Boss dossier and encounter design

You own UNI-09 — Boss dossier and encounter design.
Role: ChatGPT. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Expand ten existing profiles and proposed new antagonists into full dossiers, authored dialogue, unique phase hooks and Arsenal themes.
Relevant files: content/cards.json; docs/boss-blitz-review.md (retired; in git history); expansion.json bosses
Dependencies: UNI-04, UNI-08.
Acceptance: Existing IDs and flavor retained; distinct phase motivations; no numeric rules represented as approved; no filler.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-10 — Generic boss encounter contract

You own UNI-10 — Generic boss encounter contract.
Role: Claude. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Design data-driven boss encounter, phase/intention and personal Arsenal interfaces in one engine; separate printing behaviors.
Relevant files: engine/boss-blitz.mjs; app/boss-runtime.ts; content/dojo-game.json; content/card-effects
Dependencies: UNI-09.
Acceptance: Schema and resolver tests; deterministic phase changes, telegraphs/counterplay, co-op targeting, shared Arsenal compatibility; no card-name branching.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-11 — Corporate Ladder narrative and guardians

You own UNI-11 — Corporate Ladder narrative and guardians.
Role: ChatGPT / Claude. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Keep seven floors; write floor-specific narrative and guardian variants using current run/event hooks.
Relevant files: content/field-test.json; app/ladder/ladder-run.ts; app/ladder/ladder-bout-lines.ts
Dependencies: UNI-01, UNI-10.
Acceptance: Seven floor IDs intact; existing run plans and retries unaffected; new guardian profiles only after engine support.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-12 — Legends roster and weekly event writing

You own UNI-12 — Legends roster and weekly event writing.
Role: ChatGPT / Tommy. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Review 25 candidates, approve 5 original launch guests, write dossiers and weekly return dialogue; review rights risk.
Relevant files: expansion.json legends; prior boss briefing
Dependencies: UNI-09.
Acceptance: Original identities, no endorsement; explicit approvals; launch shortlist, archive/replay narrative and no mandatory art.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-13 — Legends Invitational / Hall of Legends

You own UNI-13 — Legends Invitational / Hall of Legends.
Role: Claude. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Build shared boss runner scheduling/archive and trophy read model; do not duplicate career ownership.
Relevant files: app/shell/routing.ts; app/collection/collection.ts; app/career/personnel.ts; new boss data
Dependencies: UNI-10, UNI-12.
Acceptance: Missed weeks remain accessible; date/seed deterministic; difficulty and rewards idempotent; spoiler-safe undiscovered records.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-14 — Canonical rules synchronization

You own UNI-14 — Canonical rules synchronization.
Role: Claude / ChatGPT. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Update canonical rule sources only for approved executable changes; project rules, tutorials, glossary and edition labels.
Relevant files: content/rules.json; content/dojo-game.json; content/effects.json; app/learn/rules-reader.tsx
Dependencies: UNI-05, UNI-10.
Acceptance: Rule, card and engine agreement; v2.3-r5 baseline not silently overwritten; tested mode/edition matrix.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-15 — JSON validation and regression automation

You own UNI-15 — JSON validation and regression automation.
Role: DeepSeek. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Write schema/ID/join/duplicate checks and fixtures; verify source-to-projection parity and all unlock references. No content design or engine architecture changes.
Relevant files: personnel/schema/; expansion.schema.json; scripts/probes/project-living-dojo.mjs; tests/
Dependencies: None; verify baseline.
Acceptance: Run actual checks; report counts and failing IDs; no self-certified semantic humor quality.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-16 — Published art reconciliation

You own UNI-16 — Published art reconciliation.
Role: ChatGPT. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Inventory published card/actor/sprite assets from main and prior chats; verify exact files and coverage before new image work.
Relevant files: redesign/handoff/PUBLISHED-FOR-CODEX.md; app/assets; redesign/fighter-sprite-packs
Dependencies: None; verify baseline.
Acceptance: Real image files and paths verified; no claimed recovery of inaccessible outputs; art optional.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-17 — Optional animation / artwork prompts

You own UNI-17 — Optional animation / artwork prompts.
Role: ChatGPT. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Produce optional image prompts and pose additions only after a selected character batch is approved.
Relevant files: personnel/campaign-art-prompts.json; existing sprite manifests
Dependencies: UNI-09, UNI-16.
Acceptance: Reuse current portraits; 32 baseline poses; extra 40/48/64 tiers proposals, not blockers.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-18 — Narrative UI and canon integration

You own UNI-18 — Narrative UI and canon integration.
Role: Claude. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Build public Backstory, crosslinks, campaign access and classified records; keep dev hub out of public spoilers.
Relevant files: app/shell/companion-app.tsx; app/career/personnel-page.tsx; app/shell/routing.ts
Dependencies: UNI-01, UNI-03, UNI-06.
Acceptance: Responsive light/dark, keyboard, reduced motion, valid links, no spoiler search leaks.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-19 — Release and acceptance

You own UNI-19 — Release and acceptance.
Role: Tommy / Claude. Repository: NullableNinja/dojo-deckbuilder. Verify current HEAD and assigned branch; read AGENTS.md.
Read the hub canon register, expansion.json, project record, source briefing and the listed files. Scope: Review actual build/test results, scope and approvals; release only approved vertical slices.
Relevant files: AGENTS.md; current main; validation report
Dependencies: UNI-03, UNI-05, UNI-14, UNI-15, UNI-18.
Acceptance: Actual npm build/test; browser evidence; exact commit; rollback path; no auto merge.
Constraints: Preserve stable catalog IDs, existing JSON schema and saves; one deterministic engine; no factions, no mandatory new art; keep proposed material distinct from implemented mechanics. Never edit generated projections as source. Work only on this assignment; no production merge without founder approval. Return exact changes, commit or patch, actual tests, blockers, decisions and next steps.

---

## UNI-08-corporate-takeover — Write The Corporate Takeover

Own only The Corporate Takeover. Read canon register, existing 41 dossiers, original Card Crew source and campaign outline in expansion.json. Write a four-stage story, each fight justified, unique opponent voice, victory/defeat/retry, and closing consequence. Preserve existing character histories, stable IDs, junior safety, no factions or mechanics invention. Return machine-readable additive JSON and reviewable script; no production edits.

---

## UNI-08-forbidden-curriculum — Write The Forbidden Curriculum

Own only The Forbidden Curriculum. Read canon register, existing 41 dossiers, original Card Crew source and campaign outline in expansion.json. Write a four-stage story, each fight justified, unique opponent voice, victory/defeat/retry, and closing consequence. Preserve existing character histories, stable IDs, junior safety, no factions or mechanics invention. Return machine-readable additive JSON and reviewable script; no production edits.

---

## UNI-08-assembly-required — Write Some Assembly Required

Own only Some Assembly Required. Read canon register, existing 41 dossiers, original Card Crew source and campaign outline in expansion.json. Write a four-stage story, each fight justified, unique opponent voice, victory/defeat/retry, and closing consequence. Preserve existing character histories, stable IDs, junior safety, no factions or mechanics invention. Return machine-readable additive JSON and reviewable script; no production edits.

---

## UNI-08-questionable-tournament — Write The Tournament of Questionable Legitimacy

Own only The Tournament of Questionable Legitimacy. Read canon register, existing 41 dossiers, original Card Crew source and campaign outline in expansion.json. Write a four-stage story, each fight justified, unique opponent voice, victory/defeat/retry, and closing consequence. Preserve existing character histories, stable IDs, junior safety, no factions or mechanics invention. Return machine-readable additive JSON and reviewable script; no production edits.

---

## UNI-08-great-paper-collapse — Write The Great Paper Collapse

Own only The Great Paper Collapse. Read canon register, existing 41 dossiers, original Card Crew source and campaign outline in expansion.json. Write a four-stage story, each fight justified, unique opponent voice, victory/defeat/retry, and closing consequence. Preserve existing character histories, stable IDs, junior safety, no factions or mechanics invention. Return machine-readable additive JSON and reviewable script; no production edits.