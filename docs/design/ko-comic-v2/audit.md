# K.O. Comic Strip: audit (Dec 12)

Today's comic (`app/replay/ko-comic.tsx`, decision 186) was played to the end in real matches on the dev server: Quick Duel
hand and Auto, wins and losses, on a phone (390×844) and a desktop (1440×900), light and dark. The result-page study
(branch `result-design`, `docs/design/result-page/audit.md` §2.9) adds Story Mode and the Corporate Ladder.

## Why it is not good

1. **It tells the wrong story.** It retells only the last blow. In most matches that is a 2–3 damage starter (Basic
   Body Kick −2, "POW!"), so the page is an anticlimax. The match's real drama (the biggest hit, a comeback from 2 HP,
   the moment the lead changed, a reversal, a Belt) never appears.
2. **Three of four panels repeat one picture.** Panels 1 and 4 are the same two-figures-standing composition; panel 2
   is a crop of panel 3's striker. It reads as repetition, not progression.
3. **Nobody is labelled.** No names on the figures and no "You". Look-alike fighters (Auntie Parry vs Gramma Uppercut)
   cannot be told apart; the loser is named only in the last caption.
4. **It does not fit a phone.** Figures are 60–90 px tall in 175 px panels; balloons are cut by the 4-line clamp
   ("THEN I'LL BLOCK YOU OFF…"); captions and the masthead tag are 9–11 px mono.
5. **Collisions.** The damage tag sits on the sound word (−6 over "STAMPED!"); the slanted clip cuts the word; the
   CASE CLOSED stamp overlaps figures; at 1440 the shell's DESK tab overlaps the overlay.
6. **Light mode was never designed.** The page and its navy scrim are identical in both themes (the CSS calls it a
   printed object), against AGENTS.md's co-equal rule.
7. **Fighters without poses break it.** A fighter with no strike or fall (Sentry Bobby) stands in the same pose in all
   four panels; a portrait-only fighter is rotated 84° to "fall", which looks like a glitch.
8. **The establishing shot establishes nothing.** Most First Printing Locations have no backdrop, so panel 1 is a
   navy gradient while its caption names the place.
9. **It shows no result.** No final HP, rounds or margin; jargon tags ("MID · 5 DAMAGE"); sound words chosen by
   `round % 3`, not by the moment.
10. **It is a timed interruption.** It auto-advances after 8.5 s (11 s still), so a phone reader loses it mid-read;
    it cannot be reopened (except in Story v2), saved or shared. The whole page is `aria-hidden` behind one sentence.
11. **It is missing where matches are most memorable.** Ladder auto-battles and the Quarterly Review never get one;
    Story v2 hides it behind a button; it needs a K.O. by an Attack.
12. **Three buttons named "See the result"** in a row on the Auto path (result-page audit §1).

Screenshots and the three prototypes are in the gallery published for the owner (not kept in the repo); the dev-only lab `ko-comic-lab.html` rebuilds them from real matches.
