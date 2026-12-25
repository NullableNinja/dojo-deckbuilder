// The Corporate Ladder (content/field-test.json; "field test" in code and saves): a roguelite run, one stop at a time.
// Seven floors of stops, and after each of the first six floors a half floor (plan 3): a landing, a fork into two
// routes of two stops, a merchant, a Coffee Break and a door. A bout (or an elite, a floor boss or an optional grudge
// match) is a normal Quick Duel started from an engine position (engine/positions.mjs) that carries the run: HP, Max HP,
// cards added and shredded, start-of-bout Focus and Equipment, plus the day's Building Notice, an elite's twist, a
// boss's Case and any edge an incident left. Between bouts: lucky finds, the Supply Closet, vending machines, event
// decks (content/ladder-events.json), the merchant and the Infirmary's choice. A Spare Uniform sends you back in once
// at half HP (the opponent keeps the damage); a second knockout ends the run, and clearing the last floor's boss wins it.
// Thin wiring over the run engine (engine/run/): every deal, effect, twist and walk is its generic resolver, read from
// data and seeded from the run's own seed, so a run replays exactly. Nothing here names an event, card, fighter or
// layout. The run's kit (finds, rerolls, the Spare Uniform, the engine position) is shared with Story Mode through
// engine/ladder/kit.mjs. The save lives in the app adapter, app/ladder/ladder-run.ts.
// The walk and shared effect plumbing are engine/ladder/walk.mjs, the choice stops (events, forks, the merchant, the
// Infirmary) engine/ladder/stop-choices.mjs and the career record engine/ladder/career-record.mjs; this file re-exports
// them, so every caller keeps importing engine/ladder/run.mjs.
import config from "../../content/field-test.json" with { type: "json" };
import { opponentSeat } from "../run/spare-uniform.mjs";
import { FIGHTERS, RUN_EQUIPMENT, afterBout, canAfford as kitCanAfford, cardName, dealCardOffers, dealFinds, grantReroll as kitGrantReroll, offerRng, rerollsAt, rerollsLeft as kitRerollsLeft, seatPosition, secondPrintingKit, shreddable as kitShreddable, spendReroll, stepRng, stepUp, takeOfferInto } from "./kit.mjs";
import { mergeTwists, settleGamble as settleRunGamble, takeEdge } from "../run/effects.mjs";
import { applyTwist, bossCaseFor, eliteTwistFor, reputationHp } from "../run/twists.mjs";
import { MEMOS, memoOfTheDay } from "../run/memo.mjs";
import { pickByWeight } from "../run/seeds.mjs";
import { gradeDifficultySteps, gradeTwist } from "./pay-grades.mjs";
import { staffFloor } from "./floor-staffing.mjs";
import { advance, applyPlain, BOONS, currentStop, resolverOf, dealFor, dealsOffers, offTheClockStop, effectWords, EVENTS, fightRulesOf, FLOOR_STOP_COUNT, FLOORS, HALF_FLOORS, isFight, layoutsFor, rngAt, rngFor, sentence, stopsFor } from "./walk.mjs";
import { chooseInfirmary, incidentFor } from "./stop-choices.mjs";
export { cardName } from "./kit.mjs";
export { BOONS, currentStop, effectWords, FLOORS, floorReached, isFight, offTheClockStop, outcomesOf, pettyCash, resolverOf, spendsCash, stopDefaultView, STOPS, stopsFor } from "./walk.mjs";
export { afterBuying, buyOffer, chooseIncident, chooseInfirmary, chooseLane, errandOutcome, forkFor, incidentFor, infirmaryFor, leaveShop, shopFor } from "./stop-choices.mjs";
export { autoContinueFloor, handFloorOf, handShare, nextBest, readSavedRecord, references, savedForm } from "./career-record.mjs";
export { chooseCorridor, corridorFor, gambleDie } from "./corridor.mjs";
const RIVAL = config.rival;
const PETTY_CASH = config.pettyCash;
const NOTICE_DECK = config.buildingNotice.deck;
// ---------- The day's Building Notice (the game-wide Memo of the Day, engine/run/memo.mjs) ----------
/** Today's Building Notice: the Memo of the Day, the same for everyone on a local date. */
export const todaysNotice = (date = new Date()) => memoOfTheDay(date);
const noticeTwist = (run) => MEMOS.find((notice) => notice.id === run.buildingNotice?.id)?.twist ?? {};
const DEALABLE_IDS = EVENTS.filter((event) => event.deck !== NOTICE_DECK).map((event) => event.id);
/** The career facts a new run copies (unseen-first dealing and held-back pacing). */
export function careerFacts(best) {
    const seen = best?.eventsSeen ?? {};
    return { fresh: DEALABLE_IDS.filter((id) => !(seen[id] > 0)), runsFinished: Math.max(0, best?.runsFinished ?? 0) };
}
/**
 * `bonusHp`: Max HP from Department references (referenceHp), granted at the start of the run. `forge`: the Forge Five
 * that join this run's Markets (app/forge/forge-five.ts), or null; the run keeps its own copy. `career`: careerFacts(best),
 * for unseen-first dealing (optional: without it every event deals at its plain weight).
 */
export function newRun(fighterId, seed, now = new Date().toISOString(), bonusHp = 0, forge = null, worldFlags = [], career = null) {
    const hp = config.startingHp + Math.max(0, bonusHp);
    const specs = forge?.on ? structuredClone(forge.specs) : [];
    const notice = todaysNotice(new Date(now));
    return {
        version: 1, id: `field-${seed}`, seed, fighterId, startedAt: now, stop: 0, hp, maxHp: hp, references: Math.max(0, bonusHp), rerolls: config.rerollsPerRun, rerolled: {}, plan: config.plan, eventsSeen: [], added: [], removed: [], focus: 0, equipment: [], bouts: [], picks: [], status: "active", spares: config.spareUniforms ?? 0, forge: specs.length ? { specs } : null, ...(worldFlags.length ? { worldFlags: [...worldFlags] } : {}), edition: "second-printing",
        cash: PETTY_CASH.start ?? 0, flags: [], edges: {}, lanes: {}, layouts: layoutsFor(seed), startMaxHp: hp,
        ...(notice.id ? { buildingNotice: notice } : {}),
        fresh: [...(career?.fresh ?? [])], runsFinished: career?.runsFinished ?? 0,
    };
}
/** The Forge Five every bout of this run brings: the copy taken when it started. */
export const runForgeFive = (run) => ({ specs: run.forge?.specs ?? [], on: Boolean(run.forge?.specs.length) });
/** Floors fully cleared: all of them for a passed run, otherwise every floor before the one the run stands on. */
export const floorsCleared = (run) => { const stops = stopsFor(run); return run.status === "won" ? FLOORS.length : stops[Math.min(run.stop, stops.length - 1)]?.floor ?? 0; };
/** Where the run stands on its walk: its stop's number among the stops this run visits, and how many it visits in all. */
export function walkPlace(run) {
    const stops = stopsFor(run);
    const visited = (stop) => !stop.lane || (run.lanes?.[stop.half] ?? "a") === stop.lane;
    return { at: stops.slice(0, run.stop + 1).filter(visited).length, of: stops.filter(visited).length };
}
/**
 * Where the run stands on the floor (or half floor) it is on, counting only the lane taken: its floor's number ("3",
 * or "2½" on a half floor) and its stop among that stretch's stops. The stage, the orders log and the ticker all say it
 * the same way (placeWords).
 */
export function floorPlace(run) {
    const stops = stopsFor(run);
    const here = stops[Math.min(run.stop, stops.length - 1)];
    const visited = (stop) => !stop.lane || (run.lanes?.[stop.half] ?? "a") === stop.lane;
    const sameStretch = (stop) => Boolean(here) && stop.segment === here.segment && (here.segment === "half" ? stop.half === here.half : stop.floor === here.floor);
    const stretch = stops.map((stop, index) => ({ stop, index })).filter(({ stop }) => visited(stop) && sameStretch(stop));
    const half = here?.segment === "half";
    return { floor: half ? HALF_FLOORS[here.half ?? 0]?.number ?? "" : String((here?.floor ?? 0) + 1), at: stretch.filter(({ index }) => index <= run.stop).length, of: stretch.length, half };
}
/** "Floor 3 · Stop 3 of 7" (or "Floor 2½ · Stop 2 of 7" on a half floor). */
export const placeWords = (run) => { const place = floorPlace(run); return `Floor ${place.floor} · Stop ${place.at} of ${place.of}`; };
/** The closing line of a finished run, stable for that run. */
export const endingFor = (run) => stepRng(run.seed, FLOOR_STOP_COUNT, 98).pick(config.endings[run.status === "won" ? "won" : "lost"]) ?? "";
const FLOOR_FLAVOR = (config.floorFlavor?.floors) ?? {};
/** A line for this stop: the floor's own lines for its kind when the data has them, else the shared list. */
export const flavorFor = (run) => { const stop = currentStop(run); if (!stop)
    return ""; const own = stop.segment === "half" ? undefined : FLOOR_FLAVOR[FLOORS[stop.floor]?.id ?? ""]?.[stop.kind]; const lines = own ?? config.flavor[stop.kind] ?? [""]; return rngFor(run, 99).pick(lines) ?? ""; };
/** The floor boss's title (content/field-test.json floors[].boss.title). */
export const bossTitle = (floorIndex) => FLOORS[floorIndex]?.boss?.title;
/** The half floor a stop belongs to (the current stop by default), or null on a floor. */
export function halfFloorFor(run, stopIndex = run.stop) {
    const stop = stopsFor(run)[stopIndex];
    const half = stop?.segment === "half" ? HALF_FLOORS[stop.half ?? -1] : undefined;
    return half ? { id: half.id, name: half.name, number: half.number, intro: half.intro } : null;
}
/** The opponent at a stop: never your own fighter. */
const opponentAt = (run, stop) => rngAt(run, stop, 1).pick(FIGHTERS.filter((id) => id !== run.fighterId));
/** The opponent at this bout: a grudge match's rival, else the stop's own draw. */
export function opponentFor(run) {
    const stop = currentStop(run);
    return fightRulesOf(stop?.kind).grudge ? rivalOpponent(run) : opponentAt(run, stop);
}
/** Starter cards still in the deck that a Shredder may remove. */
export const shreddable = (run) => kitShreddable(run);
/** The three choices at a find, the Supply Closet or a vending machine. The closet and the machine offer cards only; the machine charges HP. */
export function offersFor(run) {
    const stop = currentStop(run);
    if (!stop || !dealsOffers(stop.kind))
        return [];
    const times = rerollsAt(run, run.stop);
    const rng = offerRng(run.seed, stop.step, times, 2);
    if (stop.kind === "supply" || stop.kind === "vending")
        return dealCardOffers(rng, config.offers, { vendingCost: stop.kind === "vending" ? config.vendingHpCost : undefined });
    // After a reroll, the finds with fixed text that were just shown stay out; finds that deal a card deal a new one.
    const shown = times ? offersFor({ ...run, rerolled: { ...run.rerolled, [run.stop]: times - 1 } }).filter((offer) => !offer.catalogId).map((offer) => offer.boon) : [];
    return dealFinds(run, rng, BOONS, config.offers, new Set(shown));
}
/** Rerolls this run can still spend. */
export const rerollsLeft = (run) => kitRerollsLeft(run, config.rerollsPerRun);
/** Spend a reroll: this stop deals three new offers. Unchanged when there is none left or nothing to reroll. */
export function rerollOffers(run) {
    const stop = currentStop(run);
    if (run.status !== "active" || !stop || !dealsOffers(stop.kind) || rerollsLeft(run) < 1)
        return run;
    return spendReroll(run, run.stop, config.rerollsPerRun);
}
/**
 * Give the run one more reroll from somewhere other than the free one (a rewarded ad, later). Never past
 * maxRerollsPerRun, counting the ones already spent.
 */
export function grantReroll(run) {
    if (run.status !== "active")
        return run;
    return kitGrantReroll(run, config.maxRerollsPerRun, config.rerollsPerRun);
}
/** Whether the run can pay for an offer (a vending machine never takes your last HP). */
export const canAfford = (run, offer) => kitCanAfford(run, offer);
/**
 * Take one of the offers at this stop: only on a live run, at a stop that deals offers. A finished run never moves
 * again, and a fight is never walked past (as passStop and rerollOffers already refuse).
 */
export function takeOffer(run, offer) {
    const stop = currentStop(run);
    if (run.status !== "active" || !stop || !dealsOffers(stop.kind) || !canAfford(run, offer))
        return run;
    return advance(takeOfferInto(run, offer));
}
/**
 * Skip a stop's offers, leave the merchant, rest at an Infirmary (its first choice) or walk past an event stop whose
 * deck has nothing left. An off-the-clock grudge is optional. Other bouts, forks and dealt incidents need their own call.
 */
export function passStop(run) {
    const stop = currentStop(run);
    if (run.status !== "active" || !stop || stop.kind === "fork")
        return run;
    // Every fight is fought, grudge matches included (owner, Dec 17: grudge matches are unskippable).
    if (isFight(stop.kind) || resolverOf(stop.kind) === "keep-one")
        return run;
    if (stop.kind === "event")
        return incidentFor(run) ? run : advance(run);
    if (stop.kind === "infirmary")
        return chooseInfirmary(run, 0);
    return advance(run);
}
// ---------- Bouts ----------
/** What an elite drops when beaten: a Locker Key for a piece of Equipment, the same for the same run and stop. */
export const eliteReward = (run) => rngFor(run, 6).pick(RUN_EQUIPMENT).catalogId;
/** How each stopKinds namedTwist is dealt from the floor's band, and the chip kind it shows as. */
const NAMED_TWISTS = {
    elite: { dealFrom: eliteTwistFor, chip: "twist" },
    case: { dealFrom: bossCaseFor, chip: "case" },
};
/** The named twist at a fight stop (its kind's namedTwist, or a route stop's own `twist`: an elite twist or a boss Case), or null. */
function namedTwistAt(run, stop) {
    if (!stop || !isFight(stop.kind))
        return null;
    const named = NAMED_TWISTS[stop.twist ?? fightRulesOf(stop.kind).namedTwist ?? ""];
    const twist = named?.dealFrom(config, stop.floor, rngAt(run, stop, 13));
    return twist ? { ...twist, kind: named.chip } : null;
}
/** The twist chip for a stop: an elite's twist or a floor boss's Case, or null. */
export function twistFor(run, stopIndex) {
    const twist = namedTwistAt(run, stopsFor(run)[stopIndex]);
    return twist ? { name: twist.name, text: twist.text, kind: twist.kind, ...(twist.noReward ? { noReward: true } : {}) } : null;
}
/** The Locker Keys a lockerKeys fight at this stop drops when beaten: none when its twist says so ("Off the Clock"), one more per `rewardOffers`. */
function eliteKeysAt(run, stop) {
    const named = namedTwistAt(run, stop);
    if (!fightRulesOf(stop?.kind).lockerKeys || named?.noReward)
        return [];
    return [eliteReward(run), ...Array.from({ length: named?.rewardOffers ?? 0 }, () => rngFor(run, 18).pick(RUN_EQUIPMENT).catalogId)];
}
/** What the elite at a stop drops, as card names (empty: no Locker Key). */
export const eliteDrops = (run, stopIndex) => eliteKeysAt(run, stopsFor(run)[stopIndex]).map(cardName);
// ---------- Grudge matches ----------
const rivalVariant = (run, stop) => pickByWeight(rngAt(run, stop, 12), RIVAL.variants, (variant) => variant.weight ?? 1);
function rivalOpponent(run) {
    const stop = currentStop(run);
    const variant = rivalVariant(run, stop);
    const rng = rngAt(run, stop, 1);
    if (variant.opponent === "beaten-this-run") {
        const beaten = [...new Set(run.bouts.filter((bout) => bout.won).map((bout) => bout.opponentId))].filter((id) => id !== run.fighterId);
        if (beaten.length)
            return rng.pick(beaten);
    }
    if (variant.opponent === "next-boss") {
        const stops = stopsFor(run);
        const boss = stops.find((entry, index) => index > run.stop && fightRulesOf(entry.kind).floorBoss);
        if (boss)
            return opponentAt(run, boss);
    }
    return opponentAt(run, stop);
}
const stakesFor = (run, variant) => `No Merit: off the clock. Win: ${effectWords(dealFor(run, variant.win, rngFor(run, 17)))}, plus ${PETTY_CASH.perWin.rival ?? 0} Per Diem. Lose: you limp on at no more than ${Math.round(RIVAL.lossHpShare * 100)}% of Max HP (a loss never heals you), not out of the run.`;
/** The grudge match at this stop: its variant's words, the rival and the stakes. Null elsewhere. */
export function rivalFor(run) {
    const stop = currentStop(run);
    if (run.status !== "active" || !fightRulesOf(stop?.kind).grudge)
        return null;
    const variant = rivalVariant(run, stop);
    return { title: variant.title, text: variant.text, opponentId: rivalOpponent(run), stakes: stakesFor(run, variant) };
}
/** The match event kind for a grudge match: off the clock (app/result/match-events.ts: no Merit, no Timesheet). */
export const GRUDGE_EVENT_KIND = "ladder-grudge";
/** Whether a bout's setup event is off the clock (pays no Merit and is never charged to the Timesheet). */
export const offTheClock = (event) => event?.kind === GRUDGE_EVENT_KIND;
/** The twist on this bout: the day's Notice, the stop's elite twist or Case, a grudge variant, and waiting edges. */
function boutTwist(run, stop) {
    const named = namedTwistAt(run, stop);
    const rules = fightRulesOf(stop.kind);
    const variant = rules.grudge ? rivalVariant(run, stop) : null;
    const edge = takeEdge(run, { boss: Boolean(rules.floorBoss) }).twist;
    return [noticeTwist(run), named ?? {}, variant ? { them: variant.them } : {}, edge, gradeTwist(run.payGrade)].reduce((sum, twist) => mergeTwists(sum, { you: twist.you, them: twist.them }), {});
}
/** A staffing's seat fields laid over the dealt seat; its deck cards join any the twist already gave. */
const staffSeat = (seat, extra) => (extra ? { ...seat, ...extra, ...(seat.deck && extra.deck ? { deck: [...seat.deck, ...extra.deck] } : {}) } : seat);
/** The Quick Duel setup for this bout: the run's state as an engine position. */
export function boutSetup(run) {
    const stop = currentStop(run);
    const floor = FLOORS[stop.floor];
    const rules = fightRulesOf(stop.kind);
    const variant = rules.grudge ? rivalVariant(run, stop) : null;
    const named = namedTwistAt(run, stop);
    const reputation = reputationHp(config, stop.floor, run.maxHp - (run.startMaxHp ?? run.maxHp));
    const baseHp = floor.opponentHp + (rules.floorBoss || variant?.bossHp ? floor.bossHpBonus : 0) + (rules.hpBonus ?? 0) + reputation;
    const tries = run.bouts.filter((bout) => bout.stop === run.stop);
    // A stepUp kind (an elite, a grudge match) plays above its floor unless its twist or grudge variant sets its own step
    // (the twist route's elite twist: The Union Rep plays at the floor's level).
    // A Pay Grade (engine/ladder/pay-grades.mjs) steps every bout up on top.
    const kindStep = rules.stepUp === undefined ? 0 : named?.difficultyStep ?? variant?.difficultyStep ?? rules.stepUp;
    const step = kindStep + gradeDifficultySteps(run.payGrade);
    const equipmentRng = rngFor(run, 20 + tries.length);
    const [you, them] = applyTwist([seatPosition(secondPrintingKit(run)), { maxHp: baseHp, hp: baseHp }], boutTwist(run, stop), { dealEquipment: () => equipmentRng.pick(RUN_EQUIPMENT).catalogId });
    // Floor staffing (engine/ladder/floor-staffing.mjs) may seat someone else at the stop, such as a former employee.
    const staffed = staffFloor({ run, stop, opponentId: opponentFor(run), rng: rngFor(run, 61) });
    return {
        fighterId: run.fighterId,
        opponentId: staffed.opponentId,
        seed: (rngFor(run, 3 + tries.length).next() * 2 ** 31) >>> 0 || 1,
        difficulty: step ? stepUp(floor.difficulty, step) : floor.difficulty,
        // A step up asked for on a floor already at the top level (Floors 5-7 are master): the bout says so, never "one above".
        ...(step > 0 && stepUp(floor.difficulty, step) === floor.difficulty ? { topLevel: true } : {}),
        // A Spare Uniform retry is the same fight going on: the opponent keeps the damage from the last try.
        position: { seats: [you, staffSeat({ ...them, ...opponentSeat(them.hp, tries.at(-1)?.opponentHpAfter) }, staffed.seat)] },
        // An off-the-clock stop's bouts (stopKinds offTheClock) carry the grudge event kind, which never pays or charges.
        event: { kind: offTheClockStop(stop.kind) ? GRUDGE_EVENT_KIND : "field-test", id: `${run.id}:${run.stop}:${tries.length}`, runId: run.id },
        ...(staffed.source ? { staffedBy: { source: staffed.source, handle: staffed.handle ?? "", floor: staffed.floor ?? stop.floor + 1 } } : {}),
    };
}
/** A won fight's spoils: Per Diem, a grudge match's win effects, a twist's or Case's prize, an elite's Locker Key(s). */
function spoils(run, stop) {
    const named = namedTwistAt(run, stop);
    const rng = rngFor(run, 17);
    const variant = fightRulesOf(stop.kind).grudge ? rivalVariant(run, stop) : null;
    const dealt = [...dealFor(run, variant?.win, rng), ...dealFor(run, named?.prize, rng), { kind: "cash", amount: PETTY_CASH.perWin[stop.kind] ?? 0 }];
    let next = applyPlain(run, settleRunGamble(dealt, false).effects);
    const words = [effectWords(dealt)].filter((text) => text !== "Nothing happens");
    const keys = eliteKeysAt(run, stop);
    if (keys.length) {
        next = { ...next, equipment: [...next.equipment, ...keys] };
        words.unshift(...keys.map((key) => `Locker Key: ${cardName(key)}. You start every bout with it equipped`));
    }
    return { run: next, words };
}
/**
 * File a bout's result once. A win heals a little, pays Per Diem and any prize, and moves on; a loss spends a Spare
 * Uniform, or ends the run. A grudge match is off the clock: a loss limps on at lossHpShare of Max HP (no Spare
 * Uniform spent, the run goes on).
 */
export function recordBout(run, { stop, won, hpAfter, opponentId, auto, watched = false, pace = 1, chain = false, attempt: filedAttempt, opponentHpAfter }) {
    // A stop is filed once won; a lost attempt can be retried with a Spare Uniform.
    if (run.status !== "active" || stop !== run.stop || run.bouts.some((bout) => bout.stop === stop && bout.won))
        return run;
    const here = currentStop(run);
    if (!here || !isFight(here.kind))
        return run;
    const attempt = run.bouts.filter((bout) => bout.stop === stop).length;
    // A result screen that renders twice must not file the same attempt twice.
    if (filedAttempt !== undefined && filedAttempt !== attempt)
        return run;
    const kept = typeof opponentHpAfter === "number" && Number.isFinite(opponentHpAfter) ? { opponentHpAfter: Math.max(0, Math.round(opponentHpAfter)) } : {};
    // `watched`: an auto-battle whose reel played on screen to its end (the run commendation counts it like one);
    // `pace`: the share of its 1x length it played, when under 1 (watched faster), which the commendation counts by;
    // `chain`: Standing Orders played it (auto-continue), so the commendation files its reel as the chain's, not one-tap.
    const bouts = [...run.bouts, { stop, opponentId, won, hpAfter, auto, attempt, ...kept, ...(auto && watched ? { watched: true, ...(pace < 1 ? { pace } : {}) } : {}), ...(auto && chain ? { chain: true } : {}) }];
    const rules = fightRulesOf(here.kind);
    const cleared = (kit) => takeEdge(kit, { boss: Boolean(rules.floorBoss) }).kit;
    if (rules.limpsOnLoss && !won) {
        const limp = Math.max(1, Math.min(run.hp, Math.ceil(run.maxHp * RIVAL.lossHpShare)));
        return advance({ ...cleared({ ...run, bouts }), hp: limp }, { title: rules.limpTitle ?? "", text: `Off the clock: no Merit lost and no Spare Uniform spent. You limp on at ${limp} HP.` });
    }
    const { kit, outcome } = afterBout({ ...run, bouts }, { won, hpAfter }, config);
    if (outcome === "spare")
        return kit;
    if (outcome === "out")
        return { ...cleared(kit), status: "lost" };
    const { run: paid, words } = spoils(cleared(kit), here);
    const title = rules.wonTitle ?? "";
    return advance(paid, title && words.length ? { title, text: words.map(sentence).join(" ") } : undefined);
}
