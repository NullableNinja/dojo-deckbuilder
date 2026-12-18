# W2-20 part B: the pack opening as a game screen (sprites lane)

Design study W2-20, the pack opening (`app/collection/pack-ceremony*`). Presentation only: no pack odds, reveal
order, filing or economy changes.

| # | Decision | Why |
|---|---|---|
| 1 | At 700px and under the ceremony fills the screen (`100dvh`, no margin or radius) on the stage tokens (`--pf-stage-glow` / `--pf-stage` / `--pf-stage-deep`), with every edge padded by the safe-area insets. Wider screens keep the dialog. | The stage is the bout's own floor in both themes, so opening a pack reads as a game moment, not a form. Landscape phones (844×390) are wider than 700 and keep the height-sized dialog from collection-6. |
| 2 | Words on the stage are cream `#fffaf0` and brass `#f0dca9`, the same printed colours the bout banner uses on the same tokens. The action bar stays paper. | The stage tokens are dark in both themes, so fixed light ink holds contrast in both; no green. |
| 3 | The face-down deal is a centred flex wrap with at most three per row: cards `min(112px, (100% − 24px) / 3)`, gaps 14/12px. Five cards lie three over two. | 112px is as large as three fit at 390px with the 12px stage gutter; the old grid left the second row hanging left. |
| 4 | The reveal strip under the spotlight shows each turned card's art cropped square (`object-fit: cover`, 50% 35%), with a cream frame. Face-down cards keep their back in the same square. Callers opt in with `artFor`; the Pack Counter and Lost & Found pass the card's art, the Care Package and the Card of the Day do not and keep the whole card. | Five whole cards at 60px are unreadable; five pictures are recognisable at a glance and the spotlight above still shows the whole card. |
| 5 | A foil pull's badge becomes a FOIL stamp across the bottom of its thumb (rotated −6°, stage-edge shadow). | The pull is still marked when the strip is all you look at. |
| 6 | Haptics: `[12, 40, 18]` on the tear, `18` when a teased card turns, `[10, 30, 10, 30, 24]` for a foil, nothing extra for a plain card. All go through `app/ui/haptics.ts` and none play under reduced motion (including the caller's `still`). | An enhancement only: the sound, the glow and the stamp say the same thing. |
