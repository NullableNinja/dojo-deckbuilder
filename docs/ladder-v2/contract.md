# Ladder v2 build contract (Slice A richer stops + Slice B half floors)

Shared vocabulary for the parallel build on branch `ladder-v2`. The design is `docs/ladder-v2/plan.md` (copied from
`origin/ladder-design:docs/design/ladder/plan.md`; the rest of the bundle is readable with
`git show origin/ladder-design:docs/design/ladder/<path>`). The owner's answers are recorded in decision 303
(`docs/owner-decisions.md`) and in the section below.

## Owner decisions that override the plan

1. **Difficulty: easier band.** Target about **58% pass on balanced Standing Orders** (band 52-64% in
   `ladder:measure`). Reputation is OFF by default (`reputation.opponentHpPerMaxHpGained: 0`, the knob stays in data).
   Keep Floor 1 opponents −2 HP and Stretch = +1 Max HP unless the measure needs other numbers.
2. **Grudge matches stay:** optional, off the clock (0 Merit, never charged to the Timesheet), a loss costs HP
   (limp on at `lossHpShare` of Max HP) and never spends a Spare Uniform or ends the run; reel by default with a
   take-over button.
3. **Forks vary what they trade.** Not always "fight route vs quiet route". Every layout carries a `trade` id (e.g.
   `grudge-vs-errand`, `wager-vs-find`, `merchant-vs-rest`, `story-vs-coin`, `twist-vs-chain`) and at least 8 layouts
   over at least 5 different trades. A run deals one layout per half floor (6) so that **no two consecutive half
   floors share a trade** (seeded, deterministic), and `ladder:check` plus a test enforce: in 500 seeded runs, the
   share of consecutive fork pairs with the same trade is 0, and no single trade appears in more than 2 of a run's 6
   forks. Both routes are always two stops; length never signals risk.
4. **Building Notice: impossible to miss, one plain line.** A taped slip at run start and on the floor header, e.g.
   "Today: Casual Friday - every fighter starts with +1 Focus." Each notice has a `line` field (one sentence, < 80
   chars). Only seat-only twists.
5. **Ship both slices together;** richer stops (Slice A) are the priority if anything must trim.
6. Keep: the Ladder runs on the run's own printing (`run.edition`, decision 275) and the Spare Uniform retry keeps the
   opponent's damage (decision 279). Hard beta: a plan-2 run in progress may simply be set aside (no migration beyond
   what is cheap); old `FieldBest` records must still read.

## Data (owned by the data/engine agent)

- `content/field-test.json`: `plan: 3`. Today's fields stay. Add (shapes from plan.md §5): `floors[].band`,
  `floors[].boss.title`, `floors[].eliteTwists`, Floor 1 `opponentHp` −2, `floors[].stops` may use `"infirmary"` (now a
  choice), `halfFloors[]` (6, `after` = floor index 0..5, `number` "1½"…), `halfFloorShape {head, tail, layouts[]}` with
  `layouts[].trade` and `lanes[] {id, name, stamp: "fight"|"quiet"|"risk", tags[], stops[], prize}`, `stopKinds`,
  `pettyCash`, `shops[]`, `rival {lossHpShare, variants[]}`, `eliteTwists {early, mid, late}`, `bossCases[]`,
  `bossCasesFrom`, `reputation`, `buildingNotice {deck: "notice"}`, `incidentDeck {rarityWeights, unseenWeight,
  pacing}`, `infirmary {choices[]}` (Rest heal 12 / Stretch +1 Max HP heal 6 / Tidy shred starter heal 4),
  `autoContinue` additions (orders rows `fork`, `shop`, `infirmary`; stops `before-rival`, `fork`; `incidentRule:
  "safe-above-line"`; findValue `cash`, `flag`, `edgeFocus`, `edgeOpponentHp`).
- `content/ladder-events.json`: `{ schemaVersion: 1, events: [...] }`, one schema for every deck: `office` (49:
  today's 12 + half-floors' office + richer-stops, banded, rarity C/U/R, `heldBack` tier, up to 3 with a `then` second
  beat), `landing` (14), `door` (8), `wager` (6), `errand` (6), `payoff` (6), `coffee-break` (8 menus of 3 choices),
  `notice` (5 Building Notices: `line`, `twist {you, them}` seat-only). Event shape:
  `{ id, deck, bands?, rarity?, heldBack?, places?, requires?: {flag?, worldFlag?}, sets?: flag, payoff?: "door"|"next-landing", title, text, options: [{ label, effects?: Effect[], then?: { text, options } }] }`.
- Effects are a list of `{ kind, ... }` (Story v2 form): `hp`, `maxHp`, `focus`, `spare`, `rerolls`, `cash`,
  `card {from: "market"}`, `equipment {from: "random"}`, `shred {from: "starter"}`, `copy {from: "added"}`,
  `flag.set {flag}`, `bout.next {you?, them?}`, `bout.boss {you?, them?}`, `gamble {chance, win: Effect[], lose: Effect[]}`.
  Seat fields for `you`/`them`: `hp`, `focus`, `equipment` (count). Never a card, fighter or event ID in an effect.

## Engine (`engine/run/`, framework-free, seeded, no app imports)

- `events.mjs`: `dealEvent({ events, deck, band, place, flags, seen, fresh, runsFinished, rarityWeights, unseenWeight,
  pacing }, rng)` → event or null; never repeats within `seen`; held-back tiers by a stable string hash (not by ID
  literal); unseen-first by `fresh`.
- `effects.mjs`: `validateEffects`, `describeEffects(effects, names)`, `applyRunEffects(kit, dealtEffects)` with
  `cash`, `flags`, `edges` (`edges.next`, `edges.boss`), plus `settleGamble` that sums every numeric key.
- `twists.mjs`: `applyTwist(seats, twist)` adds seat-only deltas to `[you, them]` positions; `eliteTwistFor`,
  `bossCaseFor`, `reputationHp`, `noticeFor(dateKey, notices)` (same for everyone on a local date).
- `ladder-path.mjs`: `buildStops(config)` → one flat list: floor stops `{kind, floor, index, segment: "floor"}` and
  half-floor stops `{kind, floor, segment: "half", half, lane?: "a"|"b", deck?, slot}`; a half floor counts as the
  floor above it for `floor` (handFloor, records); `dealLayouts(config, seed)` → 6 layouts, no consecutive trade;
  `forkTradeStats(config, seeds)` for the check; `nextStopIndex(stops, index, lanes)` skips the route not taken.

## App (`app/ladder/ladder-run.ts` and friends; owned by the integration agent)

- `FieldRun` gains optional `cash`, `flags`, `pending`, `edges`, `lanes` (half index → "a"|"b"), `layouts`
  (dealt ids), `buildingNotice: { id, line, title }` (the existing `notice` stays the after-stop message), `fresh`, `startMaxHp`, `beat`.
- Exports for the UI: `forkFor(run)` → `{ half, trade, lanes: RouteCard[] }`, `chooseLane(run, "a"|"b")`,
  `shopFor(run)` → `{ shop, offers: ShopOffer[] }`, `buyOffer(run, i)`, `leaveShop(run)`, `rivalFor(run)` (grudge
  setup + variant), `infirmaryFor(run)` → choices, `chooseInfirmary(run, i)`, `twistFor(run, stopIndex)` →
  `{ name, text } | null` (elite twist or boss Case), `bossTitle(floor)`, `pettyCash(run)`, `halfFloorFor(run)`.
- Standing Orders (`app/ladder/ladder-orders.ts`): `decide` handles `fork`, `shop`, `rival`, `infirmary`; new rows read from
  data; the safe-above-line comparator; log words ("Took the Back Stairs", "Bought Shredder time for 4 Petty Cash").

## UI components (owned by the UI agent; plain props, no imports from app/ladder/ladder-run.ts)

New file `app/ladder/ladder-stops-ui.tsx` + `app/ladder/ladder-stops.css` exporting presentational components:
`NoticeSlip({ title, line, compact? })`, `RouteCards({ lanes, onChoose, chosen? })` (route card: stamp, name, "2 stops",
each stop with label and chip, prize; Details opens a sheet), `MerchantPanel({ name, keeper, text, cash, offers:
{label, text, price, affordable}[], onBuy, onLeave })`, `GrudgeSheet({ open, title, text, opponentName, stakes,
onWatch, onTakeOver, onSkip?, onClose })`, `GrudgeResult({ won, text, onContinue })`, `ChoicePanel({ eyebrow, title,
text, choices: {label, summary, disabled?}[], onChoose })` (Coffee Break, Infirmary, landings, doors), `TwistChip({
name, text, kind: "twist"|"case" })`, `CashChip({ amount })`, and map pieces `HalfStep` / half-floor path support for
`app/ladder/ladder-map.tsx`. Light and dark designed together, 360/390/430/tablet/desktop, keyboard, focus trap and restore,
Escape, reduced motion, 44px targets, tokens from `app/ui/globals.css`, no green as brand.

## Phase 2 API (binding for both the model agent and the page-wiring agent)

Phase 1 landed `engine/run/*`, the data, and `app/ladder/ladder-stops-ui.tsx`.
`app/ladder/ladder-run.ts` exports, exact names (the model agent implements them; the wiring agent calls them):

```ts
export type StopKind = "bout" | "elite" | "boss" | "boon" | "supply" | "vending" | "event" | "infirmary" | "rival" | "shop" | "fork";
export type Stop = { kind: StopKind; floor: number; segment: "floor" | "half"; index?: number; half?: number;
  part?: "head" | "fork" | "lane" | "tail"; lane?: "a" | "b"; deck?: string; slot?: number; twist?: string; payoffs?: string };
export const STOPS: Stop[];                         // skeleton, fixed length for every plan-3 run (lane kinds may differ per run)
export function stopsFor(run: FieldRun): Stop[];    // this run's stops, lanes filled from run.layouts
export function currentStop(run: FieldRun): Stop | null;   // uses stopsFor
export function isFight(kind): boolean;            // bout | elite | boss | rival
export type RouteCardData = { id: "a" | "b"; name: string; stamp: "fight" | "quiet" | "risk"; tags: string[]; prize: string;
  stops: { kind: string; label: string; chip?: string; text?: string }[] };
export function forkFor(run: FieldRun): { half: number; trade: string; lanes: RouteCardData[] } | null;
export function chooseLane(run: FieldRun, lane: "a" | "b"): FieldRun;
export function shopFor(run: FieldRun): { name: string; keeper: string; text: string; cash: number;
  offers: { label: string; text: string; price: number; sold: boolean; affordable: boolean }[] } | null;
export function buyOffer(run: FieldRun, index: number): FieldRun;   // stays on the shop stop
export function leaveShop(run: FieldRun): FieldRun;
export function rivalFor(run: FieldRun): { title: string; text: string; opponentId: string; stakes: string } | null;
export function infirmaryFor(run: FieldRun): { title: string; text: string; choices: { label: string; summary: string }[] } | null;
export function chooseInfirmary(run: FieldRun, index: number): FieldRun;
export function twistFor(run: FieldRun, stopIndex: number): { name: string; text: string; kind: "twist" | "case" } | null;
export function bossTitle(floorIndex: number): string | undefined;
export function pettyCash(run: FieldRun): number;
export function halfFloorFor(run: FieldRun, stopIndex?: number): { id: string; name: string; number: string; intro: string } | null;
export function todaysNotice(date?: Date): { id: string; title: string; line: string };
// FieldRun.buildingNotice?: { id; title; line } copied at newRun (newRun keeps its signature; it reads todaysNotice(new Date(now))).
// incidentFor(run) keeps its shape and serves every event stop (office, landing, door, wager, errand, payoff, coffee-break),
// adding `deck: string` and `beat?: 2`; chooseIncident(run, i) on a choice with a second beat stays on the stop
// (run.beat set) and incidentFor then returns the second beat.
// recordBout on a rival stop: 0 Merit, never on the Timesheet, a loss limps on at lossHpShare of Max HP (no Spare spent, run continues).
// boutSetup(run) handles rival, elite twists, boss Cases, Building Notice twist, bout.next / bout.boss edges, Reputation.
```
`app/ladder/ladder-orders.ts`: `OrderStep` gains `{ kind: "lane"; lane: "a" | "b" }`, `{ kind: "buy"; index: number }`,
`{ kind: "leave" }`, `{ kind: "infirmary"; index: number }`; `StopReason` gains `"fork"` and `"before-rival"`.
`applyStep` routes them through the functions above; `stepWords` words them.
