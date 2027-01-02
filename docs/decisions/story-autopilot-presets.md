# Decisions: Story Auto-continue presets, Careful, Steady and Push

The lead's spec (Jan 2), PR 2 after the Ladder's Standing Orders presets (#710, docs/decisions/ladder-order-presets.md).
It puts the same three names on Story's Autopilot, mapped to Story's own stops, under the same rules:
- a preset changes only where Auto-continue stops;
- Story Auto equals hand, byte for byte;
- every stop gets a one-line reason;
- the choice is remembered per save.

Story has no HP stop, so the presets differ only in what Auto-continue fights and decides.

| Decision | Reason | Who | Status |
| --- | --- | --- | --- |
| **SP-1.** The presets are data, in content/story/autopilot-presets.json. Each preset says which bout kinds Auto fights (`fights`) and which gameplay stops it decides (`decides`: `choice` for tier-ups, picks, shops and other spaces; `branch` for a crossroads; `pair` for which build dice to throw). engine/story/autopilot-presets.mjs reads the file and names no preset or bout kind. | Canonical data plus a generic reader. The routine-kinds list that lived in app/story/story-auto-continue.tsx moves into this data. | Lead; Story lane | Built |
| **SP-2.** Steady is the default and is exactly Auto-continue before presets: it fights `fight` and `carbon`, and decides every gameplay stop. `autoChoreStep`'s new `decides` option defaults to all of them, so every other caller (the simulator, the floor check, tests) is unchanged. | "Steady: today's default, unchanged." The Autopilot's running line for Steady is the old one, word for word. | Lead | Built |
| **SP-3.** **Careful** decides nothing, so every pick, tier-up, crossroads and build-dice pair waits for the player. **Push** also fights elites on Auto and leaves each crossroads to the player. On every preset, story scenes and event choices stay with the player, and the boss always stops the chain. | This follows the original spec: Careful "stops at every choice"; Push "stops only at story, bosses and forks". Story's crossroads is its fork. | Lead | Built |
| **SP-4.** Only where it stops: on every board state, a preset's move is either none (the board waits for the player) or Steady's own move. Tested over seeded Act I and II chapters. An elite that Push fights is filed through the board's one door for a bout the computer played, the same as Watch, so pay, odds and difficulty are unchanged. | "Story Auto = hand" stays byte for byte: no pay, receipt or odds code is touched. | Story lane | Built |
| **SP-5.** When Auto-continue would not move, the Autopilot's cue leads with one line of why, then what to do: "Stopped: an elite ahead", "Stopped: a crossroads", "Stopped: an event for you to answer". Screen readers hear it, because the cue is the announced status line (CampaignControlStatus `announce`). A sheet covers the dock, so while one is open the same line also heads the sheet, on every screen. "Would not move" is read from the engine's pure step, not from the moment, so a finger held on the Autopilot never shows a false "Stopped". The words are data (`why`). | The lead's spec, in the place the board already says what it waits for, and visible above the fold where the player acts. No new live region. | Story lane | Built |
| **SP-6.** The preset is a Story setting (`autoPreset` in the Story play record, its own save key), so each save keeps its own. An unknown or missing id reads as Steady. | "Remembered per save." Settings saved before presets read as Steady (saves can break; no migration). | Story lane | Built |
| **SP-7.** The control is a "Where Auto stops" radio group of three tabs across the top of the Auto-continue bar. The tabs are drawn like its Watch/Brief tabs: 44px, ember when chosen, arrow keys. While Auto runs, the Autopilot's cue says the chosen preset's line. | It reuses the dock's own control, so both themes, focus and reduced motion follow the dock. The bar shows only with Auto-continue on, so the board is unchanged for everyone else. | Story lane | Built |
