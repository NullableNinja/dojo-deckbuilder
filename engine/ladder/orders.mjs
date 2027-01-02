// Standing Orders and auto-continue on the Corporate Ladder (docs/proposals/progression-plan.md §3.3, milestone M4).
// The player sets a short list of orders once: how to fight (their Auto style), what to do at each kind of stop
// between bouts, and when to stop. Auto-continue then plays stop after stop on those orders.
//
// Every automatic choice is a pure function of (run, orders, context): `decide` reads the run and the data in
// content/field-test.json autoContinue, never a card, fighter or boon ID. An offer is valued by what taking it would do
// to the run (HP, Max HP, Focus, Spare Uniforms, cards added or shredded), and a card by its printed stats tilted by
// the style's Market weights. `applyStep` then makes the choice through the same calls a person's taps make
// (takeOffer, passStop, chooseIncident, rerollOffers, recordBout), so a run on orders equals the same choices by hand.
// Framework-free; the page (app/ladder/ladder-page.tsx) and tests drive it.
import config from "../../content/field-test.json" with { type: "json" };
import { cardScore } from "../bots/bots.mjs";
import autoStylesData from "../../content/auto-styles.json" with { type: "json" };
import { autoStyle, styleLadderHabits, validateAutoStyles } from "../seat-control.mjs";
import { runPolicy } from "../run/policy.mjs";
import { runCard, takeOfferInto } from "./kit.mjs";
import { PRESETS, readPresetId, stopLine, stopLineWords } from "./order-presets.mjs";
import { chooseCorridor, corridorFor, corridorStepWords } from "./corridor.mjs";
import { afterBuying, BOONS, buyOffer, canAfford, chooseIncident, chooseInfirmary, chooseLane, currentStop, FLOORS, forkFor, incidentFor, infirmaryFor, isFight, leaveShop, offersFor, offTheClockStop, outcomesOf, passStop, recordBout, rerollOffers, rerollsLeft, resolverOf, shopFor, spendsCash, takeOffer } from "./run.mjs";
// The Auto styles (content/auto-styles.json, validated at load by app/mat/auto-styles.ts): a style by id, or the default
// for an id no longer on file, and the habits it plays by on the Ladder (engine/seat-control.mjs styleLadderHabits).
const AUTO_STYLES = autoStylesData;
const STYLE_ERRORS = validateAutoStyles(AUTO_STYLES);
if (STYLE_ERRORS.length)
    throw new Error(STYLE_ERRORS.join("; "));
const autoStyleById = (id) => (id && autoStyle(AUTO_STYLES, id)) || autoStyle(AUTO_STYLES, AUTO_STYLES.default);
const ladderHabitsOf = (style) => styleLadderHabits(AUTO_STYLES, style);
export const AUTO_CONTINUE = config.autoContinue;
/** The stop number a log line shows: the stage's "Stop N" (a line logged before `place` keeps its walk number). */
export const logStopNumber = (entry) => entry.place ?? entry.stop + 1;
/**
 * Where a log line happened, as the stage says it: "Floor 3 · Stop 3 of 7" (`where`, engine/ladder/run.mjs placeWords). A
 * line logged before `where` keeps its old text ("Stop 23").
 */
export const logStopLabel = (entry) => entry.where ?? `Stop ${logStopNumber(entry)}`;
/** How "Play it safe" reads incidents: "safe-above-line" (best value among choices whose worst case stays above the HP line) or "worst-case" (best worst-case HP). */
const INCIDENT_RULES = ["safe-above-line", "worst-case"];
/** Every reason the orders data cannot be used (empty when it can). */
export function validateAutoContinue(data = AUTO_CONTINUE) {
    const errors = [];
    const share = (value, name) => { if (!(typeof value === "number" && value >= 0 && value <= 1))
        errors.push(`autoContinue.${name} must be in [0, 1]`); };
    share(data.handShare, "handShare");
    share(data.hpLine, "hpLine");
    share(data.vendingAbove, "vendingAbove");
    if (data.infirmaryRestBelow !== undefined)
        share(data.infirmaryRestBelow, "infirmaryRestBelow");
    if (data.incidentRule !== undefined && !INCIDENT_RULES.includes(data.incidentRule))
        errors.push(`autoContinue.incidentRule "${data.incidentRule}" is not one of ${INCIDENT_RULES.join(", ")}`);
    // decide() reads these rows by id; a missing one would leave that choice silently unanswered.
    const rows = new Set(data.orders.map((row) => row.id));
    for (const needed of ["find", "supply", "vending", "incident", "reroll", "fork", "shop", "infirmary"])
        if (!rows.has(needed))
            errors.push(`autoContinue.orders: no "${needed}" row`);
    for (const row of data.orders)
        if (!row.options.some((option) => option.id === row.default))
            errors.push(`autoContinue.orders ${row.id}: default "${row.default}" is not an option`);
    const stops = new Set(data.stops.map((row) => row.id));
    for (const needed of ["hp-line", "spare-used", "before-boss", "before-elite", "rare-find", "ask-boon", "before-rival", "fork"])
        if (!stops.has(needed))
            errors.push(`autoContinue.stops: no "${needed}" row`);
    // A "Your call" row holds the chain at every stop of one kind; only a free offer stop has a pick to hand back.
    for (const row of data.stops)
        for (const field of ["askAt", "offersAt"])
            if (row[field] !== undefined && (resolverOf(row[field]) !== "offers" || spendsCash(row[field])))
                errors.push(`autoContinue.stops ${row.id}: ${field} "${row[field]}" is not a free offer stop`);
    for (const row of data.stops)
        if (row.beforeKind !== undefined && !isFight(row.beforeKind))
            errors.push(`autoContinue.stops ${row.id}: beforeKind "${row.beforeKind}" is not a fight`);
    if (typeof data.decideAll?.label !== "string" || typeof data.decideAll?.default !== "boolean")
        errors.push("autoContinue.decideAll needs a label and a boolean default");
    for (const [key, value] of Object.entries(data.findValue))
        if (typeof value !== "number" || !Number.isFinite(value))
            errors.push(`autoContinue.findValue.${key} must be a number`);
    return errors;
}
const DATA_ERRORS = validateAutoContinue();
if (DATA_ERRORS.length)
    throw new Error(DATA_ERRORS.join("; "));
/** The orders a player starts with: each row's default, the default preset (Steady) and their Auto style. */
export function defaultOrders(style = AUTO_STYLES.default) {
    return {
        style: autoStyleById(style).id,
        preset: PRESETS.default,
        choices: Object.fromEntries(AUTO_CONTINUE.orders.map((row) => [row.id, row.default])),
        stops: Object.fromEntries(AUTO_CONTINUE.stops.map((row) => [row.id, row.default])),
        decideAll: AUTO_CONTINUE.decideAll.default,
    };
}
/** Orders read from storage or a run: unknown rows and options fall back to their defaults. */
export function readOrders(raw) {
    const saved = raw && typeof raw === "object" ? raw : {};
    const base = defaultOrders(typeof saved.style === "string" ? saved.style : undefined);
    for (const row of AUTO_CONTINUE.orders) {
        const pick = saved.choices?.[row.id];
        if (row.options.some((option) => option.id === pick))
            base.choices[row.id] = pick;
    }
    for (const row of AUTO_CONTINUE.stops) {
        const on = saved.stops?.[row.id];
        if (typeof on === "boolean")
            base.stops[row.id] = on;
    }
    if (typeof saved.decideAll === "boolean")
        base.decideAll = saved.decideAll;
    base.preset = readPresetId(saved.preset);
    return base;
}
const EQUIPMENT = new Set(["Weapon", "Gear", "Defense Equipment"]);
const printed = (value) => { const number = Number(value); return Number.isFinite(number) ? number : 0; };
/** The printed features an Auto style's Market weights read (engine/bots/difficulty.mjs MARKET_FEATURES), from card data only. */
const FEATURES = {
    attack: (card) => printed(card.stats?.["Attack Power"]) + printed(card.stats?.["Attack Bonus"]),
    guard: (card) => printed(card.stats?.Guard),
    focus: (card) => printed(card.focusValue),
    speed: () => 0,
    cost: (card) => printed(card.fpCost),
    kata: (card) => (card.subtype === "Kata" ? 1 : 0),
    equipment: (card) => (EQUIPMENT.has(card.subtype ?? "") ? 1 : 0),
};
/** What a card is worth to a style: its printed balance score, tilted by the style's Market weights on the Ladder. */
export function styleCardScore(catalogId, styleId) {
    const card = runCard(catalogId);
    if (!card)
        return 0;
    const weights = (ladderHabitsOf(autoStyleById(styleId)).marketWeights ?? {});
    return cardScore(card, "balanced") + Object.entries(weights).reduce((sum, [feature, weight]) => sum + weight * (FEATURES[feature]?.(card) ?? 0), 0);
}
const fresh = (after, before) => { const left = [...before]; return after.filter((id) => { const at = left.indexOf(id); if (at < 0)
    return true; left.splice(at, 1); return false; }); };
const edgeValue = (edges) => {
    const value = AUTO_CONTINUE.findValue;
    return [edges?.next, edges?.boss].reduce((sum, twist) => sum + (value.edgeFocus ?? 0) * (twist?.you?.focus ?? 0) - (value.edgeOpponentHp ?? 0) * (twist?.them?.hp ?? 0), 0);
};
const newFlags = (after, before) => (after.flags ?? []).filter((flag) => !(before.flags ?? []).includes(flag)).length;
/**
 * What a change to the run is worth on these orders: HP, Max HP, Focus, Spare Uniforms, shredded and new cards, Petty
 * Cash, errands taken on (flags) and edges on the next bout or boss.
 */
function gainValue(before, after, styleId) {
    const value = AUTO_CONTINUE.findValue;
    return value.heal * (after.hp - before.hp)
        + (value.cash ?? 0) * ((after.cash ?? 0) - (before.cash ?? 0))
        + (value.flag ?? 0) * newFlags(after, before)
        + edgeValue(after.edges) - edgeValue(before.edges)
        + value.maxHp * (after.maxHp - before.maxHp)
        + value.focus * (after.focus - before.focus)
        + (value.spare ?? 0) * ((after.spares ?? 0) - (before.spares ?? 0))
        + value.shred * fresh(after.removed, before.removed).length
        + value.card * fresh(after.added, before.added).reduce((sum, id) => sum + styleCardScore(id, styleId), 0)
        + value.equipment * fresh(after.equipment, before.equipment).reduce((sum, id) => sum + styleCardScore(id, styleId), 0);
}
function valueOffers(run, orders) {
    return offersFor(run).map((offer, index) => {
        const after = takeOfferInto(run, offer);
        return { index, offer, value: gainValue(run, after, orders.style), heal: after.hp - run.hp, maxHp: after.maxHp - run.maxHp, cards: fresh(after.added, run.added).length + fresh(after.equipment, run.equipment).length, hpAfter: after.hp };
    });
}
/** The best of `items` by `keys` in order (higher first); ties go to the first offered, as a person reading left to right. */
function best(items, ...keys) {
    return [...items].sort((a, b) => { for (const key of keys) {
        const diff = key(b) - key(a);
        if (diff)
            return diff;
    } return a.index - b.index; })[0] ?? null;
}
const belowLine = (run) => run.hp < AUTO_CONTINUE.hpLine * run.maxHp;
/** The offer the orders take at a find, the Supply Closet or a vending machine, or null to leave it. */
function pickOffer(run, orders, kind) {
    let valued = valueOffers(run, orders).filter((entry) => canAfford(run, entry.offer));
    if (kind === "supply" && orders.choices.supply === "skip")
        return null;
    if (kind === "vending") {
        if (orders.choices.vending === "never")
            return null;
        // A vending machine charges HP (content/field-test.json vendingHpCost): never buy below vendingAbove of Max HP.
        valued = valued.filter((entry) => entry.hpAfter >= AUTO_CONTINUE.vendingAbove * run.maxHp);
    }
    const value = (entry) => entry.value;
    if (kind === "boon") {
        const order = orders.choices.find;
        const chosen = order === "max-hp" ? best(valued, (entry) => entry.maxHp, value)
            : order === "cards" ? best(valued, (entry) => Math.min(1, entry.cards), value)
                : belowLine(run) ? best(valued, (entry) => entry.heal, value)
                    : best(valued, value);
        return chosen && chosen.value > 0 ? chosen : null;
    }
    // The closet and the machine buy a card only when it adds something by the style's score (after its HP cost).
    const chosen = best(valued, value);
    return chosen && chosen.value > 0 ? chosen : null;
}
/** Each outcome of a choice's dealt effects valued on these orders: its worst-case HP and its expected value. */
function scoreChoices(run, orders, choices) {
    return choices.flatMap((choice, index) => {
        if (choice.disabled)
            return [];
        const results = outcomesOf(run, choice.effects);
        return [{ index, worstHp: Math.min(...results.map((result) => result.after.hp)), expected: results.reduce((sum, result) => sum + result.chance * gainValue(run, result.after, orders.style), 0) }];
    });
}
/**
 * "Safe above my line": the best value among the choices whose worst case stays above the HP line; with none, the best
 * worst-case HP. (incidentRule "worst-case": the best worst-case HP, then value.)
 */
function safeAboveLine(run, scored) {
    const line = AUTO_CONTINUE.hpLine * run.maxHp;
    const safe = AUTO_CONTINUE.incidentRule === "safe-above-line" ? scored.filter((entry) => entry.worstHp >= line) : [];
    return safe.length ? best(safe, (entry) => entry.expected) : best(scored, (entry) => entry.worstHp, (entry) => entry.expected);
}
/** The choice the orders make among an incident's (or a corridor's): safe above the line, or (gambling above the line) the best expected value. */
function pickChoice(run, orders, choices) {
    const scored = scoreChoices(run, orders, choices);
    const gamble = orders.choices.incident === "gamble" && !belowLine(run);
    return (gamble ? best(scored, (entry) => entry.expected) : safeAboveLine(run, scored))?.index ?? null;
}
/** The incident choice the orders make. */
function pickIncident(run, orders) {
    const incident = incidentFor(run);
    return incident ? pickChoice(run, orders, incident.choices) : null;
}
/** A route's worth with no tag to go on: the fewest risky stops, then the most stops that are not fights. */
const laneWorth = (lane) => (lane.tags.includes("risk") ? -1 : 0) + lane.stops.filter((stop) => !isFight(stop.kind)).length;
/**
 * The route the orders take at a fork: by default the one tagged "fight" while above the HP line, else one tagged
 * "quiet", else the best-valued; "quiet": one tagged "quiet", else the best-valued. Null: ask.
 */
function pickLane(run, orders) {
    const fork = forkFor(run);
    if (!fork)
        return null;
    const order = orders.choices.fork;
    if (order === "ask")
        return null;
    const tagged = (tag) => fork.lanes.find((lane) => lane.tags.includes(tag)) ?? null;
    const fight = order !== "quiet" && !belowLine(run) ? tagged("fight") : null;
    const lanes = fork.lanes.map((lane, index) => ({ lane, index }));
    return (fight ?? tagged("quiet") ?? best(lanes, (entry) => laneWorth(entry.lane))?.lane ?? null)?.id ?? null;
}
/** What the orders buy at the merchant: what the style values, best value per Per Diem first; null to leave. */
function pickPurchase(run, orders) {
    if (orders.choices.shop === "save")
        return null;
    const shop = shopFor(run);
    const valued = (shop?.offers ?? []).flatMap((offer, index) => {
        const after = offer.affordable ? afterBuying(run, index) : null;
        return after ? [{ index, perCash: gainValue(run, after, orders.style) / Math.max(1, offer.price) }] : [];
    }).filter((entry) => entry.perCash > 0);
    return best(valued, (entry) => entry.perCash)?.index ?? null;
}
/** The Infirmary choice: the biggest heal below infirmaryRestBelow of Max HP (or always, on "rest"), else the best value. */
function pickInfirmary(run, orders) {
    const infirmary = infirmaryFor(run);
    if (!infirmary)
        return null;
    const scored = infirmary.choices.map((choice, index) => { const after = outcomesOf(run, choice.effects)[0].after; return { index, heal: after.hp - run.hp, value: gainValue(run, after, orders.style) }; });
    const rest = orders.choices.infirmary === "rest" || run.hp < (AUTO_CONTINUE.infirmaryRestBelow ?? 0.7) * run.maxHp;
    return (rest ? best(scored, (entry) => entry.heal, (entry) => entry.value) : best(scored, (entry) => entry.value))?.index ?? null;
}
/** Whether these orders hand the run back at this optional stop: never while they decide everything. */
export const stopOn = (orders, id) => !orders.decideAll && Boolean(orders.stops[id]);
/** The "Your call" stops: rows of autoContinue.stops with an `askAt` stop kind, which hold the chain at every such stop. */
const ASK_STOPS = AUTO_CONTINUE.stops.filter((row) => row.askAt !== undefined);
/** The "Your call" stop these orders hold at this kind of stop, or null. */
const askStopAt = (kind, orders) => ASK_STOPS.find((row) => row.askAt === kind && stopOn(orders, row.id))?.id ?? null;
/** The kind of stop a "Your call" reason holds at (the boon for "ask-boon"), or null for any other reason. */
export const askStopKind = (reason) => ASK_STOPS.find((row) => row.id === reason)?.askAt ?? null;
/** The kind of free offer stop whose offers a hand-back for this reason holds (a "Your call" stop's, or a rare find's), or null. */
export const offersHandedBackAt = (reason) => { const row = AUTO_CONTINUE.stops.find((entry) => entry.id === reason); return row?.askAt ?? row?.offersAt ?? null; };
/** Whether a find on offer here is rare (its kind is dealt at the rarest weight or below). */
const rareOnOffer = (run) => offersFor(run).some((offer) => (BOONS.find((boon) => boon.id === offer.boon)?.weight ?? Infinity) <= AUTO_CONTINUE.rareWeight);
/**
 * Before a bout, the orders' hand-back rules as rows of data (engine/run/policy.mjs), in priority order. The "before a
 * kind" stops are autoContinue.stops rows with a `beforeKind`. An off-the-clock fight (a grudge match) answers only to
 * its own before-kind stop: no Timesheet and no HP line.
 */
const handBack = (reason) => ({ kind: "stop", reason });
const beforeKindRules = (offClock) => AUTO_CONTINUE.stops
    .filter((row) => row.beforeKind !== undefined && offTheClockStop(row.beforeKind) === offClock)
    .map((row) => ({ when: { kind: row.beforeKind, asked: false, [`stop:${row.id}`]: true }, then: handBack(row.id) }));
const FIGHT_RULES = Object.freeze([
    ...beforeKindRules(true),
    { when: { offClock: true }, then: { kind: "fight" } },
    // No `asked` here: a full Timesheet hands back every bout until the player chooses to keep going unpaid.
    { when: { timesheetFull: true, unpaid: false }, then: handBack("timesheet-full") },
    // The handoff's line is the preset's (engine/ladder/order-presets.mjs); the orders' choices keep autoContinue.hpLine.
    { when: { asked: false, "stop:hp-line": true, belowStopLine: true }, then: handBack("hp-line") },
    ...beforeKindRules(false),
    { then: { kind: "fight" } },
]);
/** The facts FIGHT_RULES read, from the run, the orders and the context. */
const fightFacts = (run, orders, context, stop, asked) => ({
    kind: stop.kind, offClock: offTheClockStop(stop.kind), asked,
    timesheetFull: Boolean(context.timesheetFull), unpaid: Boolean(context.unpaid), belowStopLine: run.hp < stopLine(orders) * run.maxHp,
    ...Object.fromEntries(Object.keys(orders.stops).map((id) => [`stop:${id}`, stopOn(orders, id)])),
});
/** The next automatic step on these orders. Pure: the same run, orders and context always give the same step. */
export function decide(run, orders, context) {
    const stop = currentStop(run);
    if (run.status !== "active" || !stop)
        return { kind: "stop", reason: "run-over" };
    // handFloor comes from career-record.mjs autoContinueFloor: every floor while newGroundGate is off (owner, Dec 17).
    if (stop.floor + 1 > context.handFloor)
        return { kind: "stop", reason: "new-ground" };
    // Pressing Auto-continue on a stop acknowledges it, so an optional stop does not hand that same stop back again.
    const asked = context.ack === run.stop;
    switch (resolverOf(stop.kind)) {
        case "fight":
            return { ...runPolicy(FIGHT_RULES, fightFacts(run, orders, context, stop, asked)) };
        case "route": {
            if (!asked && stopOn(orders, "fork"))
                return { kind: "stop", reason: "fork" };
            const lane = pickLane(run, orders);
            return lane ? { kind: "lane", lane } : { kind: "stop", reason: "fork" };
        }
        case "choice": {
            const index = pickInfirmary(run, orders);
            return index === null ? { kind: "pass" } : { kind: "infirmary", index };
        }
        case "incident": {
            if (!incidentFor(run))
                return { kind: "pass" };
            if (orders.choices.incident === "ask")
                return { kind: "stop", reason: "ask" };
            const index = pickIncident(run, orders);
            return index === null ? { kind: "stop", reason: "ask" } : { kind: "incident", index };
        }
        case "keep-one": {
            // The corridor: keep the die (and roll or walk away at its event) the incident order would choose.
            const corridor = corridorFor(run);
            const index = corridor ? pickChoice(run, orders, corridor.choices) : null;
            return index === null ? { kind: "stop", reason: "ask" } : { kind: "corridor", index };
        }
        case "offers": {
            if (spendsCash(stop.kind)) {
                const index = pickPurchase(run, orders);
                return index === null ? { kind: "leave" } : { kind: "buy", index };
            }
            // A "Your call" stop is the player's pick every time, as the incident order "ask" is: pressing Auto-continue
            // never passes it, so it also covers the rare-find stop at the same boon.
            const yourCall = askStopAt(stop.kind, orders);
            if (yourCall)
                return { kind: "stop", reason: yourCall };
            if (!asked && stop.kind === "boon" && stopOn(orders, "rare-find") && rareOnOffer(run))
                return { kind: "stop", reason: "rare-find" };
            const chosen = pickOffer(run, orders, stop.kind);
            if (!chosen && orders.choices.reroll === "nothing-scores" && rerollsLeft(run) > 0)
                return { kind: "reroll" };
            return chosen ? { kind: "take", index: chosen.index } : { kind: "pass" };
        }
    }
    return { kind: "stop", reason: "ask" };
}
/**
 * Make a step on the run through the same calls a person's taps make. A fight needs its bout's result (filed as an auto
 * bout). A stop changes nothing.
 */
export function applyStep(run, step, bout) {
    switch (step.kind) {
        case "fight": return bout ? recordBout(run, { stop: run.stop, won: bout.won, hpAfter: bout.hpAfter, opponentHpAfter: bout.opponentHpAfter, opponentId: bout.opponentId, auto: true, chain: true }) : run;
        case "take": {
            const offer = offersFor(run)[step.index];
            return offer ? takeOffer(run, offer) : run;
        }
        case "pass": return passStop(run);
        case "incident": return chooseIncident(run, step.index);
        case "reroll": return rerollOffers(run);
        case "lane": return chooseLane(run, step.lane);
        case "buy": return buyOffer(run, step.index);
        case "leave": return leaveShop(run);
        case "infirmary": return chooseInfirmary(run, step.index);
        case "corridor": return chooseCorridor(run, step.index);
        case "stop": return run;
    }
}
// ---------- Words ----------
/** The stop card's heading and line, and its one-line reason (`why`), for each reason auto-continue handed the run back. */
export const STOP_WORDS = {
    "run-over": { title: "The run is over", text: "Auto-continue has nothing left to climb.", why: "Stopped: the run is over" },
    "new-ground": { title: "New ground", text: "This fighter has not reached this floor in a run fought at least half by hand. Fight on yourself: a floor opens for auto-continue once a run reaches it with at least half its bouts fought by you.", why: "Stopped: a floor not yet reached by hand" },
    "timesheet-full": { title: "Timesheet full", text: "Ladder pay is used up for today. Watch the bouts to keep earning, or keep going unpaid.", why: "Stopped: today's Ladder pay is used up" },
    ask: { title: "Your call", text: "The orders say to ask you here. Make this choice yourself, then auto-continue picks up again.", why: "Stopped: a choice your orders leave to you" },
    "hp-line": { title: "HP below your line", text: "Patch up or fight this one yourself, or press Auto-continue to carry on.", why: "Stopped: HP under your line" },
    "spare-used": { title: "Spare Uniform used", text: "Knocked out, and the Spare Uniform is on: you're back up at half HP, and they're still hurt. Press Auto-continue to go back in, or fight it yourself.", why: "Stopped: a Spare Uniform was used" },
    "before-boss": { title: "Floor boss ahead", text: "Your orders stop before a floor boss. Fight it yourself, or press Auto-continue to send your agent in.", why: "Stopped: a floor boss ahead" },
    "before-elite": { title: "Elite ahead", text: "Your orders stop before an elite. Fight it yourself, or press Auto-continue to send your agent in.", why: "Stopped: an elite ahead" },
    "rare-find": { title: "A rare find", text: "Your orders stop when a rare find is on offer. Pick it yourself, then auto-continue picks up again.", why: "Stopped: a rare find on offer" },
    "ask-boon": { title: "Your call: a boon", text: "Your orders ask you at every boon. Pick one of the three, then auto-continue picks up again.", why: "Stopped: a boon for you to pick" },
    fork: { title: "A fork", text: "Your orders stop at a fork. Choose a route yourself, then auto-continue picks up again.", why: "Stopped: a fork in the route" },
    "before-rival": { title: "Grudge match ahead", text: "Your orders stop before a grudge match. It is off the clock: watch it or fight it yourself. Only the route you pick at the fork avoids one.", why: "Stopped: a grudge match ahead" },
    you: { title: "Stopped", text: "You stopped auto-continue. Pick up where it left off whenever you like.", why: "Stopped: you pressed Stop" },
};
/** The one line a stop shows for why it stopped: "Stopped: an elite ahead", or the HP line in the preset's words. */
export const whyStopped = (reason, orders) => reason === "hp-line" ? `Stopped: HP under ${stopLineWords(orders)}` : (STOP_WORDS[reason] ?? STOP_WORDS.you).why;
/** Stops that hand the player one choice: once they make it by hand, auto-continue picks up again on its own. */
export const RESUMES_AFTER_ANSWER = new Set(["ask", "rare-find", "fork", ...ASK_STOPS.map((row) => row.id)]);
/**
 * What becomes of a stop card once the run has changed: "keep" while the run still stands on the stop it was handed back
 * at; once the player has moved it on by hand, "resume" for a stop that only asked them one choice, else "clear" (the
 * card spoke of a stop that has gone).
 */
export function afterHandBack(reason, at, run) {
    if (!run || run.id !== at.id || run.status !== "active")
        return "clear";
    if (run.stop === at.stop)
        return "keep";
    return RESUMES_AFTER_ANSWER.has(reason) ? "resume" : "clear";
}
const floorName = (run) => FLOORS[currentStop(run)?.floor ?? 0]?.name ?? "";
/** The orders log's line for a choice step (a fight's line is written by the page, which knows the bout). */
export function stepWords(before, step) {
    const stop = currentStop(before);
    switch (step.kind) {
        case "take": {
            const offer = offersFor(before)[step.index];
            return offer ? `${stop?.kind === "vending" ? "Bought" : "Took"} ${offer.label}${offer.cost ? ` for ${offer.cost} HP` : ""}.` : "Took a find.";
        }
        case "pass": return stop?.kind === "infirmary" ? "Rested at the Infirmary." : stop?.kind === "event" ? "Walked on." : "Left the offers.";
        case "lane": {
            const lane = forkFor(before)?.lanes.find((entry) => entry.id === step.lane);
            return lane ? `Took ${lane.name.replace(/^The /, "the ")}.` : "Took a route.";
        }
        case "buy": {
            const offer = shopFor(before)?.offers[step.index];
            return offer ? `Bought ${offer.label} for ${offer.price} Per Diem.` : "Bought from the merchant.";
        }
        case "leave": return "Left the merchant.";
        case "infirmary": {
            const choice = infirmaryFor(before)?.choices[step.index];
            return choice ? `Infirmary: ${choice.label}.` : "Took the Infirmary's choice.";
        }
        case "incident": {
            const incident = incidentFor(before);
            const choice = incident?.choices[step.index];
            return incident && choice ? `${incident.title}: ${choice.label}.` : "Answered an incident.";
        }
        case "reroll": return "Rerolled the offers.";
        case "corridor": return corridorStepWords(before, step.index);
        case "fight": return `Bout on ${floorName(before)}.`;
        case "stop": return STOP_WORDS[step.reason].title;
    }
}
