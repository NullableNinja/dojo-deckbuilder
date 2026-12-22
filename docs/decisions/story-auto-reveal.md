# Story Auto lane, PR B: the scene reveal and Auto

Rows to fold into docs/owner-decisions.md at the end of the push (branch mat/reveal-not-over-auto; brief docs/briefs/story-auto-finish.md, ticket 1).

| Decision | Reason | Who | Status |
|---|---|---|---|
| A scene reveal never opens while Auto holds the player's seat | The reveal is modal and pauses Auto until "Got it". With AUTO pressed right after the face-off, the queued opening reveal opened over the Auto bout and held it at round 1 (6 of 6 runs on main). This is likely what made Auto "seem" broken to a player who stayed on the mat. | Claude (mat/reveal-not-over-auto) | Done |
| A reveal still queued when Auto takes the seat is dropped, not shown later | Showing it after the Auto sheet closes is exactly the hold above. The scene stays readable: Auto's scene changes are fight-log lines ("Scene Change: …") and visible beats on the stage, and the Current Scene chip opens the card any time. | Claude (mat/reveal-not-over-auto) | Done |
| The old "keep it queued while a dialog is open" exception for Auto goes | It queued a reveal for an Auto bout whenever a dialog was open, and that reveal then paused Auto when the dialog closed, the same hold by another door. A player at the table (not on Auto) still gets every reveal, waiting for any open dialog as before. | Claude (mat/reveal-not-over-auto) | Done |
| The queue moves to app/mat/scene-reveal-queue.ts | So a test can drive it with a real Auto session, and match-table.tsx shrinks. Only the queue moved, so the diff stays clear of the open mat PRs (#320, #342, #346). | Claude (mat/reveal-not-over-auto) | Done |
