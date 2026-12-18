# Monetisation readiness (December 2026)

**What this is:** a study for Tommy, at the lead's request. It covers three things: how a brand-new player's first
session goes on a phone; which reasons to come back exist and which are missing; and where a future revenue line
could fit without making the game pay-to-win or breaking the economy.

**What it is not:** a build. There is no code, SDK or paid service here. Each section ends in options with their pros,
cons and risks, and Tommy decides.

**Sources:**
- The phone numbers come from `scripts/measure/first-session-measure.mjs`. It plays a fresh save at 390x844, on the
  built site, with no throttling.
- Hand-play pacing comes from [auto-pacing-case-study.md](auto-pacing-case-study.md).
- Load times on a slow phone come from [../performance-audit.md](../performance-audit.md).
- Everything else is read from the content files and docs named inline.

---

## 1. The first session on a phone

### What happens, step by step

| # | Screen | Probe time | What a person spends | What the player gets |
|---|---|---|---|---|
| 1 | Cold open: Home's lead card, "Orientation Day · Fight the Dummy" | 0.3 s | Home is ready in about 3.5 s on a throttled phone (Fast 3G, 4x CPU) | One ember button in the thumb slot. "I know the drill" skips it. |
| 2 | Face-off (Sensei Ducktape vs the Crash Test Dummy) | 1.7 s | One tap | — |
| 3 | The guided fight | 16 s | About 2 to 4 minutes to read the guide's notes (the card promises "2 min") | 13 guide steps and 21 taps: 3 "Next", 17 taps on what the guide lights, 1 dialog. |
| 4 | Result: "You're oriented." | 17.6 s | Reading | +100 Merit (a one-time welcome), Clearance Level 1 at 100 of 150. The main button is "The Fundamentals →" (the exams); "Browse the cards" sits beside it. |
| 5 | Home after the win | 18 s | — | The lead becomes "The Corporate Ladder · Start a run". **"2 Booster Tickets saved · Pack Counter opens at Clearance Level 2."** The Daily Bout chip reads "Daily Bout at L4 · 800 Merit to go". |
| 6 | One more match by hand | — | About 7 minutes (Ladder floor or Quick Duel; Level 1→2 takes 7 to 9 minutes of hand play) | Clearance Level 2 opens the Collection and the Card Library, and pays 1 ticket and 1 Foil Sheet. |
| 7 | **The first pack** (Pack Counter) | not measured | — | Three tickets are waiting by then. |

**Totals:**
- First win: about 3 to 5 minutes after a cold open.
- First pack: about 12 to 15 minutes after a cold open, and only if the player plays a second match on day one.
- The Daily Bout (the main daily reason to return) opens at Level 4, about 900 Merit, which is 6 to 9 hand matches or
  about an hour.

### Where players may drop off

1. **The first pack is shown, then sealed.** Home says "2 Booster Tickets saved" right after the first win, then
   "opens at Clearance Level 2". A card game's strongest first-session moment, opening a pack, sits one more match
   away behind a requirement.
2. **The first win points at homework.** The result's main button is "The Fundamentals" (four exams). The reward is
   Merit, a number the player hasn't learned to care about yet.
3. **No reason to come back tomorrow, yet.** Day one ends before Level 4, so the Daily Bout, Today and the Job Board
   (Level 8) are all still sealed. The opt-in daily reminder exists (`app/today/app-reminders.ts`), but it has nothing
   to remind about.
4. **Orientation is long for a phone.** It has 13 steps with "Skip tour" at every step. That's fine for learners; it's
   the step most likely to lose an impatient player.
5. **Blind spot: there are no field numbers.** The game has no analytics. Every figure above is from the lab, and
   there is no way to see where real players stop.

### Options (first session)

| Option | Pros | Cons / risks |
|---|---|---|
| **A. Open the first pack in session one.** Unseal the Pack Counter at Level 1. Or make the Orientation result's main button "Open your first pack" (both tickets are already paid). | The genre's best hook lands at about 5 minutes instead of 15. No economy change: the tickets are already granted. | Moves an unlock in `content/packs.json`. The pack opening is unmeasured, so the ceremony needs a phone pass. |
| **B. Give the first win a "next" that's a game, not a test.** Make the main button "Your first real match" (Quick Duel) and keep the Fundamentals as the second button. | The next 7 minutes reach Level 2 on their own. | Learners who want the exams lose a tap. |
| **C. Show tomorrow at the end of day one.** Open a small daily task earlier (for example the Daily Bout at Level 2), or end the session with "Tomorrow: Daily Bout opens at L4 · N to go". | It gives the reminder something to say. | It must not feel like a chore: the owner rejected "look at me do this one daily battle" energy (`docs/owner-decisions.md` #236). |
| **D. Privacy-first field counters.** Opt-in, anonymous step counts (reached the Face-off, the first win, the first pack, day 2) in the existing Supabase project. | Real funnel data instead of lab guesses. | A privacy policy becomes mandatory (§4), the save sync gets a second job, and it needs an owner decision on consent wording. |

---

## 2. Retention loops today

| Loop | Opens at | Rhythm | Pays (always through `careerStore`) |
|---|---|---|---|
| Hand matches (Quick Duel, Ladder by hand) | Level 1 | Any time | Win: 100 Merit and 1 Booster Ticket. Loss: 40 Merit and 1 Ticket Stub (3 stubs make a ticket). |
| First win of the day | Level 1 | Daily | 50 Merit and 1 stub |
| Win streak | Level 1 | Every 3rd straight win | 2 stubs |
| Story Mode (the Casebook) | Level 1 | Finite chapters | Merit (outside the Timesheet's daily cap); Gold Stars per case and arc, earmarked for that case's fighter |
| Corporate Ladder (7 floors) | Level 1 | Runs | Merit; the Timesheet gives the Ladder room for 1,350 Merit a day |
| Clearance Level 1-30 | — | Lifetime | Unlocks, tickets, Foil Sheets, cosmetics and Gold Stars per level (Level 30 at 41,750 Merit; about 90 hours for a typical player) |
| Daily Bout | Level 4 | Daily, the same seed for everyone, with a day streak | The day's card |
| Quarterly Review (boss) | Level 4 (Today) | Weekly; 3 tries a day | Merit, stubs and tickets at damage milestones |
| Bulletin (Weekly Incident), Office Pool | Home | Weekly | Office Pool: 300 Merit for a perfect bracket |
| Personnel Track and ranks | Level 3 (Personnel); Gold Stars from Level 7 | Lifetime, per fighter | 10 levels per fighter, Temp to Partner, for Gold Stars |
| Job Board | Level 8 | Daily rotation | Stubs; a Foil Sheet on the punch card |
| Night Shift | — | Weekends | No streak, by design |
| Rivalry | — | Two-week seasons | A cosmetic stamp (pay switched off) |
| Lost & Found | — | Daily | Switched off (`enabled: false`) |

### Hooks by horizon

- **Day 1 (will they come back tomorrow?)**
  - Exists: the first-win-of-the-day bonus and an opt-in local reminder.
  - Missing: something visible at the end of session one that is *only* available tomorrow. Everything daily is sealed
    until Level 4 or 8.
- **Day 7 (do they have a week?)**
  - Exists: the Quarterly Review, Bulletin and Office Pool (weekly), the Daily Bout streak, Story chapters.
  - Missing: a weekly view of "what you did, what's left this week". Each loop keeps its own week.
- **Day 30 (do they have a goal?)**
  - Exists: the level track to 30, the per-fighter ranks (now visible on the mat and the Face-off), booster series
    completion, Story's arcs.
  - Missing: a named season with a start and an end (Rivalry has the shape but pays nothing), and a collection goal
    shown as a goal ("Series 2: 61 of 96").
- **Guard rail:** the shop rules forbid timers, rotations, login rewards and streak bonuses
  (`docs/collection-packs-plan.md` §6.4). New hooks should be goals and content, not chores.

---

## 3. Where a revenue line could fit

### The rules any option must keep

- **Never sold, for anything:** Merit, Clearance Levels, Gold Stars, Workshop refinements, Forge slots, fighters,
  anything that changes a match (`docs/collection-packs-plan.md` §6.2).
- **Real money is a separate owner decision with a legal review per country.** It may buy only direct items (a named
  cosmetic) or Foil Sheets with the odds printed. It never buys Booster packs or anything random without the odds
  shown. Belgium and the Netherlands treat paid random items as loot boxes (§6.4).
- **The one reward door stays one door.** Play pays through `careerStore` (`fileResult`, `fileIdeaPay` and
  `grantRewards`, which all meet in `filePaid`). A purchase should not be a reward: make it an **account entitlement**
  that the Wardrobe reads. The founder entitlement already works this way: `app_metadata.paper_fu_entitlements`,
  granted by hand today (`app/platform/account-identity.ts`, `docs/supabase-setup.md`). The economy, its tests and the
  health ratchet then stay untouched.

### Options

| Option | What a player buys | Pros | Cons | Risks |
|---|---|---|---|---|
| **1. Supporter pack** (one-time) | A badge, a title, a card back and a mat frame, marked "Supporter" | The smallest build: entitlements and the Wardrobe already exist. Honest, and no economy impact. | Low ceiling: one purchase per player. | Needs accounts, a payment provider and refund handling. Players without an account can't buy. |
| **2. Direct cosmetics** (named items) | Card backs, mat frames, uniforms, K.O. poses, each priced on its own | The plan allows exactly this. It scales with content. The Wardrobe has the slots: 12 card backs, 12 mat frames, 10 tokens and 39 titles already ship. | Needs a steady art supply, and art is the bottleneck: Claude makes no art; ChatGPT's queue sets the pace. | Selling the **Personnel Track looks** would cheapen what Gold Stars earn. Keep the sold line separate from earned looks. |
| **3. Season pass of looks** (a free and a paid track over about 8 weeks) | A themed run of cosmetics, earned by playing during the season | The genre's strongest day-30 hook. Gives Rivalry a purpose. | Breaks the stated rules: no timers, countdowns or rotations. Needs a content cadence of several looks a month. | FOMO pressure clashes with the game's tone and the owner's "no chore" stance. It needs the rules relaxed first, as an explicit owner decision. |
| **4. Paid Foil Sheets** ("you choose the card" foil) | A foil version of a card you pick | Allowed by the plan; direct, not random. | It's a currency in all but name, a second wallet beside Petty Cash. | If a sheet ever yields a *random* foil, it becomes a loot box. The "no new currency" rule (`docs/bosses-v3.md`) pushes against it. |
| **5. Pay once in the stores, free on the web** | The app itself | No economy work at all. No ongoing pressure on the design. | Store paywalls hurt discovery. A free web build competes with the paid one. | It needs the store packaging work in §4 anyway. |

**If Tommy wants revenue, the order that keeps risk lowest:**
1. **Option 1** first. It is the existing entitlement plus a payment page.
2. **Option 2** once the art queue can deliver steadily.
3. **Option 3** only after a deliberate decision to change the shop rules.
4. **Option 4** last, if ever.

---

## 4. Store-ready polish gaps

Needed for any store listing, whether or not the game ever sells anything:

| Gap | Today | What a store needs |
|---|---|---|
| Privacy policy and terms | None in the app; only plans in `docs/accounts-plan.md` and `docs/platform-plan.md`. Cloud save already stores personal data (Supabase). | Both stores require a privacy policy URL; terms are expected once anything is sold. |
| Store screenshots | The manifest has no `screenshots`. | Phone and tablet screenshots at each store's sizes. `npm run shots` already produces both themes at phone and tablet sizes, but not at store sizes. |
| Icons and splash | 192, 512, maskable 512 and SVG icons, plus the Apple touch icon. No splash or launch images. | A 1024 px store icon (App Store). Splash or launch screens for an installed app on iOS. |
| Packaging | An Electron desktop wrapper and an offline zip. No Android (TWA) or iOS wrapper. | A TWA for Google Play; a native wrapper for the App Store. Each is its own decision. |
| Account deletion | Exists (cloud save delete). | Apple requires it in the app; it's there. |
| Placeholders | Every filed Personnel Track look shows "Art on order"; rank insignia are queued (AR-ART-5). | Reviewers and players see placeholders as unfinished. Either deliver the art or hide looks until it exists. |
| Crash and funnel data | None, by design. | Not required, but without it a store launch is blind (see option D in §1). |
| Age rating | Comic office martial arts, no gore. | Each store's questionnaire. Likely the lowest "cartoon violence" tier. |

---

## 5. Questions for Tommy

1. **First pack:** should a new player open their first pack in session one (§1, option A)?
2. **Field data:** opt-in, anonymous funnel counters, yes or no (§1, option D)? A "yes" makes the privacy policy
   urgent.
3. **Revenue:** none, a supporter pack, direct cosmetics, or a paid store app (§3)? A season pass needs the shop rules
   changed first.
4. **Stores:** web only for now, or a Google Play listing (a TWA, the smaller step) before the App Store?
