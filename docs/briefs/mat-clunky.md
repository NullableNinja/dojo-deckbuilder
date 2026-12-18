# BUILD BRIEF: "playing the game feels clunky"

Four small PRs, one per issue, ordered by player impact. Line numbers come from the investigation, which ran against two different origin/main heads: 9886f2a0 for issues 1, 3 and 4, and 8c40a60f for issue 2. Each builder should `git fetch origin main` and re-check the line numbers before editing.

Rules for every PR:
- Presentation and interaction only. PR 2 is the one exception: it carries one small engine contract fix.
- No branching on card IDs or names. Mobile-first. 44px targets.
- Light and dark are designed and checked together. Honour reduced motion. Green is only for guard states.
- Run `npm run build` and `npm test`. Do not commit or push without the owner's go-ahead.

Shots for every PR, unless the PR says otherwise:
- Before and after, at 390x844 with touch and at 1440x900.
- Light and dark.
- Fresh save, and the veteran save at `scratchpad/rescore/veteran-save.json`.
- Store them under `scratchpad/mat-clunky/<pr>/`.

Landing order is not the same as impact order:
- PR 4 and PR 2 are small and independent, so they can land now.
- PR 1 has to fold into M3, or follow it.
- PR 3 can run alongside the others, but must rebase on M2 because both change the action bar and dock words.

---

## PR 1: The standing card hides playable cards (issue 2), size M

**Problem.** On the phone, the card you tap stands up on top of the rest of your hand. The cards behind it lose every "playable" marker, so playable cards get missed.

**Root cause.** All of it is presentation; the engine is fine.
- `app/mat/phone-mat.css:667` has `@media (orientation: portrait) { .pm-stand { bottom: 8px } }`. Together with the size at `:272` (`min(60vw,240px,28dvh)`, z-index 20), the stand rises out of the hand. It covers 59% of the fan, and the cards next to it are left with about 14x14px to tap.
- While a card stands, the rest of the fan is weakened:
  - `:247` fades it to opacity .62.
  - `:251` hides every why-chip.
  - `:252` and `:531` push the slots 18px lower.
  - `:255` hides the picked slot with opacity 0.
- The cards behind the upright one have no playable marker at all:
  - `:526-528` give playable and unplayable cards the same transform.
  - `:261` removes the ring on digital faces.
  - `:530` hides `.sf-why` and `.pm-card-hint`.
  - `app/mat/phone-hand-card.tsx:91` prints only the name on the edge strip.
- `app/mat/hand-layouts.ts:96-103` (`uprightIndex`) stands up the first playable card, even when it is a +0 Focus Bad Habit.
- A single tap on the stand plays the card (`app/mat/phone-hand-fan.tsx:185`, with the hint at `:197`). That contradicts `docs/phone-mat.md:34`.
- Nothing outside the stand puts the card back. Only the dock's To hand (`phone-mat.tsx:130`) and Escape (`match-table.tsx:509-518`) do.

**Exact fix.**
1. **Put the stand above the hand, never over it.** In portrait, `.pm-stand { bottom: 100% }` of `.pm-hand`, sized with M3's `--pm-stand-w: min(52vw,200px,22dvh)`. Move the pager and hint into the piles row. If the stand would cover more than 30% of a fighter, show only the top of the card and leave the full rules to the dock's Read. Landscape at `:387` stays as it is.
2. **Keep the fan whole.** Remove `:247`, `:251`, `:252` and `:531`. Replace `:255` with a visible "picked" empty slot: dashed `--pf-line-strong`, at least 44px.
3. **Give every card, including the ones behind, a playable marker that is not just colour.**
   - Bring back the playable lift at `:526-528`.
   - Playable edge strip: an ember tab with ▲ and the action word from `hint()`.
   - Not-playable edge strip: a hatched ink strip with ✕ NOT NOW.
   - Stop hiding the why-chip and hint at `:530`.
4. **Rank the upright default by action.** `uprightIndex` should take the primary action type and rank it by `HAND_PRIORITY` (`hand-action.ts:7`), so `bad-habit-focus` comes after play-attack and play-card. This is generic, with no card checks. PR 2 depends on it; if PR 2 lands first, PR 2 ships this ranking and PR 1 reuses it.
5. **Put the card back** by tapping the picked slot (`select(null)` at `phone-hand-fan.tsx:125`), or with a pointerdown on `.phone-mat` outside `.pm-stand`, `.pm-fan`, `.pm-dock` and any open dialog. Ignore the fan scrub gesture. Keep Escape, and restore focus with `focusHandCard`.
6. **Tapping the stand reads the card.** Swipe-up or the dock's primary button plays it. Update the hint text at `:197` to match.
7. **Speed lane.** None of the above needs the stand in the same frame as the tap. If focus moves to the stand at all, do it in rAF after mount.

**Tests to add.**
- Turn `scratchpad/mat-clunky/stand/stand-measure.playwright.js` into a gate:
  - the stand overlaps the fan by 0%;
  - every card on screen keeps at least 1936px² tappable while a card stands;
  - playable and unplayable behind cards differ in some feature other than colour;
  - the stand covers 30% or less of a fighter;
  - run at 360, 390 and 412 wide and in landscape, light and dark, with motion and with reduced motion.
- A unit test that `uprightIndex` prefers play-attack and play-card over `bad-habit-focus`, and falls back to Junk only when nothing else is playable.
- Update `tests/learn/first-match-tour.test.mjs`, which pins "tap again" and the hint text, and check the tour steps in `app/learn/tour`.
- The #268 mat byte ratchet.

**Shots.**
- 390, both themes, both saves: idle with a Bad Habit early in the hand; stand open with three playable neighbours; picked slot; outside-tap put-back; reduced motion.
- Also 360x800 in dark.
- 1440, both themes: confirm the desktop table mat (`qd-hand`) is unchanged.

**Lane.** Mobile (mat UI). Fold it into M3 or land it straight after; it touches the same stand sizing and piles row. It takes on the Speed lane's stand-one-frame-later rule. The upright ranking (step 4) is shared with PR 2.

---

## PR 2: The game picks the Bad Habit, then makes you find and confirm it (issue 1), size S

**Problem.** Only one Bad Habit copy can be cashed for +1 Focus: the one the engine picked. The identical copies say "NOT NOW", and cashing takes a stand-then-confirm with a "Check the preview" prompt that has no preview.

**Root cause.**
- Engine contract bug. The rule says you may discard any one Bad Habit (`content/dojo-game.json:606-611`, `economy.badHabitFocus`), but the engine ties the action to the first copy:
  - `engine/game-base.mjs:2214-2219` `badHabitActions` emits one action, tied to `hand.find(...)`.
  - `:2221-2224` `cashBadHabit` ignores `action.cardId`.
  - `:3047` dispatches the action without the cardId.
- The mat lights only the card whose id is on the action (`app/mat/hand-action.ts:9-14`, `match-table.tsx:455`).
- For the other copies, `engine/why-not.mjs:73-76` falls through to `handPlayBlock` (`game-base.mjs:2493`). That gives "not-now", shown as `content/why-chips.json:16`.
- The wording is generic:
  - `app/mat/phone-decisions.ts:37` says "Confirm <card> / Check the preview before playing."
  - `app/mat/mat-parts.tsx:53` labels the action "+1 Focus" while the card face prints "+0 FOCUS".

**Exact fix.**
1. **Engine.**
   - `badHabitActions` emits one `bad-habit-focus` action per matching copy in hand, each with that copy's `cardId`. It reads the catalogId from `definition.economy.badHabitFocus`, never from a literal.
   - `cashBadHabit(player, cardId)` discards the named copy. When no cardId is given, it falls back to the first copy, so old replays still apply.
   - Once per turn stays enforced by `badHabitFocusUsed`.
2. **Dock.**
   - When the action is legal in Yell, add a brass-tone dock chip "Discard a Bad Habit · +1 Focus". It cashes in one press, needs no stand, is at least 44px and works from the keyboard.
   - Not ember and not green.
   - No auto-cash: keeping Junk in hand matters for Junk-bottoming Guards (`effect-compositions.mjs:213`) and Kata of the Unlearned Bad Habit.
3. **Words.**
   - When a hand Bad Habit stands, the commit says "Discard for +1 Focus". This applies to `phone-decisions.ts:37` and to `actionHint`/`playLabel` in `mat-parts.tsx:53`.
   - Drop "Check the preview" for actions that have no preview.
4. **Feedback.** Rely on the existing fight-log line "cashes in a Bad Habit for 1 Focus" and the Focus counter tick. Both are non-blocking.
5. **Upright ranking.** If PR 1 has not landed, ship the `uprightIndex` ranking from PR 1 step 4 here.

**Tests to add.**
- Change `tests/engine/combos-choices.test.mjs:77-81`: every Bad Habit copy is offered, cashing copy 2 discards copy 2, and nothing is offered after one use. Also check the no-cardId fallback.
- `why-not` reports every copy as playable before the cash, and every copy as spent after it.
- Bots: `engine/bots/difficulty.mjs:123` still cashes the first copy. The sim and balance fingerprints must not change. Check that difficulty-lookahead does not branch once per identical copy; collapse identical actions if it does.
- `tests/learn/first-match-tour.test.mjs:57` (its HAND_PRIORITY copy).
- The dock-chip label test.

**Shots.** 390 and 1440, both themes, both saves:
- Yell with 0, 1 and 3 Bad Habits;
- the second copy tapped and standing, with the commit label;
- the dock chip, including 360px wide in dark;
- after cashing: the counter, the log line, and the other copies marked "spent";
- reduced motion.

**Lane.** Bug hunt. It owns the engine contract fix and its tests. Economy should review it, because it owns `economy.badHabitFocus` but is busy on M1. The dock chip and commit words overlap M2 (dock words), so agree the label with M2 and rebase whichever lands second. The upright ranking overlaps M3 and PR 1.

---

## PR 3: A play locked my other Attacks and nothing said why (issue 3), size M

**Problem.** Being Stapled, or using a Combo that says "you cannot play more Attacks this Yell", locks the Attacks left in hand. The mat shows only a vague "LOCKED", the action bar still says "Make your play", and the fight log is silent. Both rules work as printed.

**Root cause.**
- Both locks reduce to the single reason "restricted", and the cause is thrown away:
  - Staple: `engine/game.mjs:533-542` `stapleAllows`, read at `:524` and `:2464`.
  - Combo: `engine/effects/ops/choice-selections.mjs:116-121` calls `engine/effects/host/seats.mjs:181` `restrictActions`, which emits no event.
- From there to the screen:
  - `engine/why-not.mjs:76` hands "restricted" to `content/why-chips.json:11` for the generic words.
  - `app/mat/why-chip.ts:43` only fills in detail for the "zone" reason.
- Where the screen hides or misses it:
  - The phone hides the tabs at `phone-mat.css:251` and `:530`.
  - `phone-decisions.ts:19` has fixed action-bar text.
  - `app/mat/fight-log.ts` has no status line.
  - The Combo's warning lives only in a `title` tooltip (`mat-parts.tsx:249-252`), which touch screens never show.

**Exact fix.**
1. **Engine, read-only.** `why-not.mjs` returns the cause, read from the data the engine already checks:
   - `{kind:"restricted", source, until}` from the restriction entry;
   - a new `{kind:"stapled", zone}` from the staple.
   - Nothing changes state, and the RNG is not touched.
2. **Words in `why-chips.json`.**
   - "STAPLED HIGH": "Can't play: you're Stapled to High. Attack High, or discard another card to pull the staple — you have none."
   - "ATTACKS DONE": "Can't play: {source} ended your Attacks this Yell."
   - `why-chip.ts:43` fills these in, taking the source's name from card data.
3. **Lock notice.** In `match-table.tsx`, which serves both mats, compare the hand's reasons before and after each human action. When cards that were playable become stapled or restricted, post one line to the existing polite live region, for example "Weaponized Serenity: no more Attacks this Yell (6 in hand)."
   - Skip opponent turns, open dialogs and Auto.
   - When nothing is playable, `phone-decisions.ts:19` shows the reason plus "Move to Ascend".
4. **Phone group tab.** One shared tab above the hand, such as "2 LOCKED · STAPLED HIGH", outside the hidden-tab rules. It is at least 44px tall and clear of "Hand list" at 360px.
5. **Warn before the tap.** The Combo button gets a visible second line, "Ends your Attacks this Yell", whenever its rules end Attacks. Use the existing rule-to-words at `effect-program.mjs:1516`; never check a card id.
6. **Fight log.**
   - `restrictActions` emits the existing "fighter-restricted" event, so `fight-log.ts:102` prints it.
   - Add a status line: "Pinning Stance staples you to High."

**Tests to add.**
- `why-not`: unit cases for stapled with a zone, and for restricted with a source and expiry, built from seeded positions (reuse `scratchpad/mat-clunky/lock-repro.mjs` and `lock-staple-pos.mjs`).
- `tests/collection/card-faces.test.mjs`: tab word limits for the new chips.
- `fight-log`: lines for the status and for fighter-restricted from `restrictActions`.
- Lock notice: fires on a human lock, and stays silent on opponent turns, open dialogs and Auto.
- Replay and fingerprint tests updated for the new event. No rule outcome may change.

**Shots.** 390 and 1440, both themes, both saves:
- Staple: Basic Jab blocked by Pinning Stance, then Basic Shin Kick locked, showing the notice, the group tab and the fight log.
- Combo: the button showing its warning line, then the hand after the Combo.
- The action bar when nothing is playable.
- The hand list and the phone desk showing the new reasons.

**Lane.** Screens. Ask Story to check the final sentences. This overlaps:
- M2, on the action bar and Combo button words;
- M3, on the phone tab placement and the hidden-tab rules that PR 1 removes.

If PR 1 lands first, step 4 only needs the group tab.

---

## PR 4: A full 25/25 HP bar looks damaged (issue 4), size S

**Problem.** On the phone, the "25/25 HP" label is a solid box sitting inside the right end of the bar. In dark mode it is almost the same colour as an empty track, so a full bar reads as about 70% full.

**Root cause.**
- `app/mat/phone-mat.css:130` (`.pm-hp strong`) is absolutely positioned inside the bar, with `background: var(--pf-surface-raised)`. In dark that is #343941, against the track #25292e (`:123`) and the trail (`:125`). The label is rendered at `phone-mat.tsx:217`.
- The health tier is correct (`app/ui/hp-words.ts:6-9`).
- Secondary, on desktop: `app/mat/mat.css:3884` uses the literal `#3a1a1a !important` as a red-brown "damage" track. #293's check (`tests/build/state-colour-tokens.test.mjs`) only reads `hp-bar.css`, so this line was never caught.

**Exact fix.**
1. **Phone.** Move the `<strong>` out of `.pm-hp` into its own grid cell beside the bar (the cleaner option at `phone-mat.tsx:217`).
   - Transparent background, `color: var(--pf-ink)`.
   - Drop " HP" from the visible label to win back width; `aria-valuetext` still says "25 of 25 HP, Steady".
   - Keep the lethal-ghost danger box at `:287`.
   - Fallback if a grid cell is not possible: `overflow: visible; margin-inline-end: 8.5ch` on the bar, with the label at `inset: 0 auto 0 calc(100% + 6px)`.
2. **Desktop.** Replace `mat.css:3884` `#3a1a1a` with `var(--pf-board-charcoal)`, the neutral track the result screen already uses.

**Tests to add.**
- New `tests/ui/hp-full.test.mjs`:
  - `healthTier(25,25)` is "healthy", `healthTierWord` is "Steady", and `hpValueText(25,25)` is "25 of 25 HP, Steady";
  - boundaries at max 30, and 17, 16 and 8 out of 25;
  - `.pm-hp-fill` uses `var(--pf-health-high)`;
  - the `.pm-hp strong` rule has no non-transparent background and is not placed inside the bar.
- Extend `state-colour-tokens.test.mjs` to the HUD track rule in `mat.css`: no hex or rgb literals.
- In both THEMES (`tests/helpers/theme-contrast.mjs`), the HUD track token resolves to none of the `--pf-health-*` or `--pf-danger` values, and the label ink is at least 4.5:1 on the HUD paper.

**Shots.**
- 390, both themes, both saves: HUD at 25/25, 16/25, 8/25, and lethal-ghost.
- 1440, both themes: HUD at 25/25 and after one hit, showing the neutral track.
- Also check the phone landscape and tablet variants.

**Lane.** L15 (tokens/colours). It follows on from #293's HP tokens. This overlaps M1 (clear faces and HUD), which Economy is building now. If M1 already restructures `.pm-hp`, Economy folds step 1 into M1 and L15 keeps step 2 and the token tests.

---

## Side findings (not in these PRs)

- **Phone frame shifted left.** On the phone mat the whole frame looked about 12px left of centre: the logo and "ROUND" were cut at x=0, and there was a dark strip on the right, even though scrollWidth was 390 (see `focus/` shots 05 and 06). This needs a separate Bug hunt task.
- **Dead code.** `engine/game-base.mjs:1691` writes a `restrictAttackCount` status that nothing reads. It is a clean-up candidate.

---

## For the owner

You were right on all four points. Three are about how the screen shows things. Only the Bad Habit one is a small bug in the game itself.
- **The hand.** The card you tap stands up on top of the rest of your hand. That hides the cards behind it and removes the marks that show they can be played, which is why playable cards got missed. We will move the standing card above the hand, keep every card visible with a clear "playable" or "not now" mark, let you tap anywhere else to put it back, and make a tap on the standing card read it rather than play it.
- **Bad Habit.** The game quietly picked one Bad Habit copy and made you find and confirm that exact one. Any copy will now work, and there will be a one-press "Discard a Bad Habit · +1 Focus" button. It still won't cash it for you, because keeping Junk can matter.
- **The locked Attacks.** They were real rules: being Stapled after a Block, or a Combo that ends your Attacks for the turn. The game just never told you. It will now name the cause on the card, in a one-line notice, and in the fight log, and warn you on the Combo button before you press it.
- **The health bar.** The 25/25 label was a box sitting inside the bar that looked like missing health. It will move beside the bar.

These are four separate fixes. The health bar and Bad Habit ones are small and can go first. The hand fix lands with the planned hand and stand work, and the lock messages follow the new dock wording.
