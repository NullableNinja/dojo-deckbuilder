# Decisions: bosses-v3/content

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push. IDs are left for the lead to assign.

| ID | Decision | Why |
| --- | --- | --- |
| — | The nine Boss Profile cards keep their printed text for now; each Boss's revision 3 summary lives in content/bosses/v3/roster.json. | Story Mode still deals these Profiles on the original rules (another lane's content); reprinting them now would change live Story fights. They are reprinted when Story moves to V3. |
| — | The Regional Manager is its own revision 3 Boss Profile (DDB-BPR-BBZ-001, ATK 3 / DEF 3 / Speed 2); the mat shows this week's fighter as the Manager. | The engine seats a Boss Profile, and fixed numbers keep every week's damage score comparable. No new art: the fighter's sprite is the face. |
| — | Captain Cone's lanes alternate Mid and Low, not High-Mid-Low. | A V3 Boss strikes with its own signature cards, and Cone's two are Mid and Low. The question (Block the posted lane) is the same. |
| — | Signature Boss Attacks and the Regional Manager's Profile are stamped `bossRevision: 3`: the original Boss Blitz's shared Arsenal and random ladders skip them, so its 32-card Arsenal and digests are unchanged. | No V1 or V2 behaviour moves before step 5 switches the modes. |
| — | Content ships with the doc's starting numbers; the hand-proxy sim clears every fight (and beats the Regional Manager outright). | Tuning to the §8 bands is build step 3, with the answering, Auto and memo-blind judgements; this PR only proves the content is valid, fair and plays as announced. |
| — | The 12 player cards will take drop-in `EXP` IDs (content:check --assign) rather than `BBZ`. | The drop-in folder is the documented path for new player cards and never lets a card invent its ID. |
| — | A V3 phase may start on `{ anyOf: [2–3 triggers] }`; Director Clipwell's Triplicate (Filing Deadline fired or 50% HP) and Chief Inspector Buffer's Buffing Cycle (sign broken or 50% HP) use it. | Codex review of #108: the design names two triggers for those phases, and with only the HP one a fired, non-repeating deadline left Clipwell with no clock pressure until half HP. |
