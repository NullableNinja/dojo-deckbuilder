# Owner's push brief (December 17, 2026)

Verbatim from the owner (Tommy). Where it conflicts with ChatGPT's roadmap (`docs/handoff/2026-12-15-chatgpt/`), this brief wins.
Owner clarifications given in chat on December 18 are at the end.

---

You are the lead for a big push on Dojo Deckbuilder (repo: NullableNinja/dojo-deckbuilder). This is an intentional, all-out push: run as many parallel lanes as makes sense. Work ONLY in this repo. Never touch dojo-deckbuilder-classic (the original card game, kept separate), -v2 or -2b.

## 0. Ground rules (read first, follow the whole time)

- Before anything else, read CLAUDE.md, the decisions log, the gameplay notes, and the open PRs. Don't redo merged work.
- Write PUSH_PLAN.md first: every lane, its branch name, what it depends on, its merge order, and its definition of done. Keep it updated as lanes finish. Also keep PUSH_LOG.md: one line per merged PR, decision, or blocker.
- One lane = one branch = one PR. Keep PRs focused. Rebase on main before merge. Merge in dependency order, and re-run the full suite on main after each merge.
- I'm the only player and we're not in beta. Saves can break. Spend zero effort on save migration or backward compatibility.
- Small design and code calls are yours. Record each in the decisions log with a one-line reason. Only stop and ask me for things that change the game's direction, cost money, or need a hand step in Supabase or GitHub settings. Batch those questions into one list; don't stall a lane waiting.
- Use the skills you have: brainstorming before new systems, systematic debugging for bugs, test-driven development for fixes and new rules, verification before completion before calling anything done, requesting code review before merge, and the UI Motion Kit and Design skills for screens.

### Definition of done (every lane)

1. Full test suite passes (re-run it, don't assume).
2. Typecheck and lint pass.
3. npm run budget passes.
4. Playwright check at phone sizes 360x800, 390x844 and 412x915, plus one landscape phone, one tablet and one desktop size. Attach screenshots to the PR.
5. New or changed behavior has tests.
6. PR description says what changed, why, any numbers you picked, and anything you couldn't verify.

## Phase 0: urgent security + get green (do first)

A. CVE-2026-143945 (critical, CVSS 9.8): a memory corruption flaw in JSON.parse in Node.js 26.0 through 26.15.0. Can crash or run code on any Node 26 process that parses untrusted JSON. Fixed in 26.15.1. Node 22 and 24 are not affected. Updating npm packages does NOT fix it; only the Node runtime does.
  - Find every place Node runs for this project: .nvmrc, .node-version, package.json "engines", .github/workflows (setup-node versions), Dockerfiles, hosting config (Vercel/Netlify/etc. runtime setting), any server, API route, serverless function or script that parses request bodies.
  - Pin everything to Node 24 LTS (preferred) or 26.15.1+. Add an "engines" field and a CI step that fails on an affected Node version.
  - Report exactly what ran on Node 26 before the fix and what I need to change by hand (hosting dashboard, my own computer).
B. Fix the main build. Its checks have failed since Dec 15.
C. Merge PR #62 (my Dec 13 decisions).
D. Finish or close out the sessions that stopped at the usage limit: Boss Blitz V2 Milestone A, Security hardening batch 1, UX findings batch 2, Quarterly Review V2, Case Files V2 pilot, Ladder overhaul items, Owner decisions batch, cleanup lanes 41 and 47. Keep what's useful, close what's replaced by this push (say why in the PR).

## Phase 1: my decisions (apply these)

### Ladder and Auto
- Corporate Ladder dice: build the lead session's plan on its own branch. Between floors, roll two dice and keep one (1-2 heals 3 HP, 3-4 corridor event, 5-6 gives 4 Petty Cash). Add 8 gamble stops that only pay inside the run. Reuse Story's dice tray. Keep Auto win rates within 2 points.
- Auto-continue: allow it everywhere, including Floor 1 for a new fighter.
- STOP PENALIZING AUTO. Auto should feel rewarding. Leveling on the Ladder with Auto must not take days. Remove the Timesheet penalty on unwatched contract fees. Rethink every Auto cut (Rivalry half credit, Job Board, the one-turn hand-off cap, Hiring Round past the daily cap). Target: a level-up on Auto in a reasonable single play session. Show old vs new numbers in the PR.
- Grudge matches stay unskippable.
- A reload during Auto resumes where the match was.
- Where Take over shows during Auto: your call.

### Economy
- Routine contract fee: raise it. Job Board moves to steps of 50.
- Job Board full-board bonus: brainstorm 3 options, pick one, explain it in the PR.
- Hiring Round: after 2+ wins, keep one drafted card.
- Gold Stars: redesign as a permanent stat bonus per level (e.g. L1 +5 HP, L2 +1 ATK, L3 +1 DEF, L4 +1 SPD, more after). Design the full ladder of levels and balance it.
- Office Pool: small prize for a bracket with one wrong pick.
- Lost and Found: turn it on. The daily pick waits until I've filed one match that day.
- Keep the name Petty Cash, game-wide. Keep Bake Sale.
- Foil Sheets: no picking which card turns foil.

### Daily Bout redesign (replaces the free card per day)
- Each day is a challenge built around that day's card: I start with it and must use it. Win = add it to my deck, or foil it if I own it. Design the rotation to run for the whole card pool (~600 days) without repeats, with a mix of challenge types so it doesn't get stale.

### Screens and names
- Call the boss mode Boss Blitz everywhere.
- Old Case Files links quietly open the right page.
- Welcome chapter gets real section headings.
- Desktop gets the tablet team sheet. Remove or rethink the desktop left sidebar. I like the mobile look and hate that sidebar.
- Story on "your agent": your call (the 4 HP opponent cut restores the tested win rates).
- Away-sparring saves move to the new save format.
- Small engine calls from lanes 03, 05, 06, 10, 40, 45: your call.

### Things I don't understand (you decide, then explain)
- Office Memos and where they apply, Memo of the Day pay, showing 12 or 13 modes, weekend Daily Bout and Night Shift, the Rivalry stamp, the Ladder phone pass ("Today's filing", which feels weird).
- For each: one plain sentence on what it is, and whether you kept, simplified, merged or cut it. Lean toward simpler.

## Phase 2: big rebuilds (brainstorm doc first, then build)

For each, write a short design doc in docs/ (goals, what's wrong today, 2-3 directions, the one you picked and why) before building.

- Story Mode: Claude owns it now (I took it from ChatGPT; there's no ChatGPT story doc). Study the current Story Mode, brainstorm, then rebuild from scratch: story arc, chapters, characters, dialogue, pacing, rewards, and how it ties into the rest of the game. Use the existing sprites wherever they fit.
- Bosses V3: don't ship Boss rules V2 as is. Rethink bosses from scratch (identity, mechanics, phases, counterplay, rewards), then build them. Also design new cards for Boss Blitz and spell each one out fully (name, cost, effect, rarity, flavor text, art description).
- Character sprites: each character already has 31-32 poses, made by ChatGPT. Claude does NOT make art. Your job:
  1. Audit every character's set: which poses exist, which the game actually uses, any missing, broken, mismatched or unused.
  2. Wire up unused poses where they add life (idle variety, reactions, signature moves, win/loss, story beats).
  3. Decide whether expanding toward ~50 per character is worth it. If so, list exactly which new poses, for which characters, and where each would be used.
  4. Make sure sprite loading stays fast on phones (lazy loading, sprite sheets, sizes) and stays within the budget.

## Phase 3: quality passes (one lane each, in parallel)

- Mobile UI/UX (needs significant work): phone first. Audit every screen at phone size. Fix layout, overflow, tap targets (44px min), readability and contrast, thumb reach, navigation depth, loading, empty and error states, and motion. Keep one consistent design system (tokens, spacing, type). Before/after screenshots per screen in the PR.
- Speed: 23 routes are over the load-time budget. Get every route under it. Code splitting, lazy assets, image sizes, bundle analysis. Report before/after numbers.
- Bugs: hunt them with systematic debugging (play every mode on Auto and by hand at phone size, read error logs, check edge cases). Every fix gets a test that failed before it.
- Clean code: clear names, small focused functions, no duplication, comments that explain why (not what), a short header note at the top of each module saying what it does. Remove dead code. Add a short clean-code checklist to CLAUDE.md so every future session follows it.
- Missing functionality: find anything half built, stubbed, TODO'd, or shown in the UI but not working, and finish or remove it.
- Enhancements and consolidation: look for new features worth adding and for modes or systems that overlap and could merge. Write a short proposal doc listing each idea with effort and payoff. Build the clear wins; leave the big ones as proposals for me.
- Accessibility: run an accessibility review on the main screens and fix what it finds.

## Phase 4: full security review

- Run the Claude Security plugin over the whole repo and fix everything real. List anything you judged a false positive and why.
- Dependencies: npm audit, update anything with a known vulnerability, remove unused packages. Re-confirm the Node version fix from Phase 0.
- Secrets: scan the repo and git history for keys or tokens. Make sure only the Supabase publishable key ships to the browser. Never the service role key.
- Web app: input validation, XSS (any raw HTML rendering), content security policy and security headers, safe redirects, rate limits on anything that writes, error messages that don't leak details.
- Supabase (project wbgntwffbwitdtrvwxoc). The advisor found:
  - public.rls_auto_enable() is SECURITY DEFINER and anyone can call it, even signed out. Revoke EXECUTE from anon and authenticated, or remove it.
  - delete_my_account, file_ladder_ghost, file_pack_pulls, file_rivalry_kos and rivalry_standings are SECURITY DEFINER and callable by any signed-in user. Each must check auth.uid(), validate its inputs and set a fixed search_path. Use SECURITY INVOKER where you can.
  - Leaked password protection is off. Remind me to turn it on (dashboard switch).
  - Review every RLS policy on all 5 tables: a player can only read and write their own rows, except data that's meant to be shared (like ladder ghosts), which must be read-only to others.
- Write every database change as a migration and tell me which ones I must run by hand. Migrations 3 and 4 are already waiting on me.

## Art requests (for ChatGPT, not you)

Keep one file, ART_REQUESTS.md, that I can paste straight into ChatGPT. Claude never makes art. For each item: ID, the character, scene or card, the pose or shot, a detailed art description that matches the existing style, size and format, background (transparent or not), and where it's used in the game. Group by Story scenes, Story poses, Bosses, Boss Blitz cards and new sprite poses. Mark which are needed to ship vs nice to have. Until art arrives, use clear placeholders and keep working.

## When you finish

Give me a short summary:
1. What merged (PR links), and what's still open and why.
2. Old vs new numbers for Auto rewards, contract fees and Gold Stars.
3. Every decision you made, one line each.
4. The plain-sentence explanations of the features I didn't understand, with what you did to each.
5. Everything I need to do by hand (Supabase migrations, dashboard switches, hosting Node version, my own computer), as a checklist.
6. The art list, with a count per group.

---

## Owner clarifications (chat, December 18)

- **Story:** completely Claude's call — start fresh or rework pieces; full creative freedom. ChatGPT reviews continuity as a second set of eyes; the owner has the final say.
- **Supabase:** Claude applies migrations directly through the connector (and any later changes), recording each one in `supabase/migrations/`.
- **Auto pacing:** run a case study before picking the "reasonable single play session" target.
- **Gold Stars:** per fighter. Claude designs the ladder.
- **Owner's own machine (Node / Electron desktop app):** the owner checks offline.
