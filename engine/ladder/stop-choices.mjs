// The Corporate Ladder's stops that ask for a choice (engine/ladder/run.mjs is the public face): event decks and
// errands, the fork between two routes, the merchant and the Infirmary. Each deals from the stop's own seeded
// generator (engine/ladder/walk.mjs), so the same run and stop always offer the same choices.
import config from "../../content/field-test.json" with { type: "json" };
import { pickWeighted } from "./kit.mjs";
import { cashCost, settleGamble as settleRunGamble } from "../run/effects.mjs";
import { dealEvent, duePayoff, secondBeat } from "../run/events.mjs";
import { bandOf } from "../run/twists.mjs";
import { advance, applyPlain, currentStop, dealFor, effectWords, EVENTS, FLOORS, HALF_FLOORS, layoutById, pettyCash, rngAt, rngFor, sentence, settleInto, spendsCash, stopsFor } from "./walk.mjs";
const SHOPS = config.shops;
const INFIRMARY = config.infirmary;
const STOP_KINDS = config.stopKinds;
const INCIDENT_DECK = config.incidentDeck;
/** The deck a floor's event stop deals from. */
const FLOOR_EVENT_DECK = "office";
// ---------- Event decks ----------
/** The event dealt at a stop: a due errand payoff first where the stop pays them off, else from the stop's deck. */
function eventAt(run, stop) {
    const seen = run.eventsSeen ?? [];
    if (stop.payoffs) {
        const due = duePayoff({ events: EVENTS, flags: run.flags ?? [], seen, at: stop.payoffs });
        if (due)
            return due;
    }
    const deck = stop.deck ?? FLOOR_EVENT_DECK;
    const place = stop.segment === "half" ? HALF_FLOORS[stop.half ?? -1]?.id : FLOORS[stop.floor]?.id;
    return dealEvent({
        events: EVENTS, deck, band: bandOf(config, stop.floor), place, flags: run.flags ?? [], worldFlags: run.worldFlags ?? [], seen,
        fresh: run.fresh ?? [], runsFinished: run.runsFinished ?? 0, rarityWeights: INCIDENT_DECK.rarityWeights, unseenWeight: INCIDENT_DECK.unseenWeight,
        pacing: INCIDENT_DECK.pacedDecks.includes(deck) ? INCIDENT_DECK.pacing : null,
    }, rngAt(run, stop, 4));
}
/** An event's options as choices, their cards dealt; a choice that costs more Petty Cash than the run holds is disabled. */
function choicesOf(run, options, salt) {
    const rng = rngFor(run, salt);
    return options.map((option) => {
        const effects = dealFor(run, option.effects, rng);
        const words = effectWords(effects);
        const summary = option.then ? (effects.length ? `${words} · There is more to it` : "There is more to it") : words;
        return { label: option.label, summary, effects, ...(option.then ? { then: true } : {}), ...(cashCost(effects) > pettyCash(run) ? { disabled: true } : {}) };
    });
}
/**
 * How the errand at an errand stop went, read from the run record only: `paid` (its payoff was dealt), `waiting` (taken,
 * payoff not yet due), `open` (taken, and the run ended before it paid), `declined`, or null (no errand met there).
 * Errands are matched to errand stops in walk order, the order the run met them.
 */
export function errandOutcome(run, stopIndex) {
    const stops = stopsFor(run);
    // The route not taken at a fork holds errand stops this run never met, so they stay out of the walk order.
    const walked = (stop, at) => at < run.stop && stop.deck === "errand" && (!stop.lane || run.lanes?.[String(stop.half)] === stop.lane);
    const order = stops.flatMap((stop, at) => (walked(stop, at) ? [at] : [])).indexOf(stopIndex);
    const seen = run.eventsSeen ?? [];
    const errand = seen.map((id) => EVENTS.find((event) => event.id === id)).filter((event) => event?.deck === "errand")[order];
    if (order < 0 || !errand?.sets)
        return null;
    const paid = EVENTS.some((event) => event.deck === "payoff" && event.requires?.flag === errand.sets && seen.includes(event.id));
    if (paid)
        return "paid";
    // Only taking an errand sets its flag (engine/run/events.mjs flagsSetBy), so a met errand without it was declined.
    if (!(run.flags ?? []).includes(errand.sets))
        return "declined";
    return run.status === "active" ? "waiting" : "open";
}
/** The incident at this event stop (any deck), with its choices dealt: never one already met this run. A second beat in progress comes back as that beat. */
export function incidentFor(run) {
    const stop = currentStop(run);
    if (!stop || stop.kind !== "event")
        return null;
    if (run.beat?.stop === run.stop) {
        const event = EVENTS.find((entry) => entry.id === run.beat.event);
        const then = event ? secondBeat(event, run.beat.option) : null;
        // The second beat deals from its own salt (14, not 4), so its cards are not a replay of the first beat's draw.
        if (event && then)
            return { id: event.id, title: event.title, text: then.text, deck: event.deck, beat: 2, choices: choicesOf(run, then.options, 14) };
    }
    const event = eventAt(run, stop);
    if (!event)
        return null;
    return { id: event.id, title: event.title, text: event.text, deck: event.deck, choices: choicesOf(run, event.options, 4) };
}
/**
 * Make a choice at an incident: its effects apply (a gamble rolls from the run's seed). A choice with a second beat
 * stays on the stop (run.beat), and incidentFor then deals that beat; otherwise the run moves on.
 */
export function chooseIncident(run, index) {
    const incident = incidentFor(run);
    const choice = incident?.choices[index];
    if (run.status !== "active" || !incident || !choice || choice.disabled)
        return run;
    const { run: next, outcome } = settleInto(run, choice.effects, incident.beat ? 15 : 7);
    if (choice.then && !incident.beat)
        return { ...next, beat: { stop: run.stop, event: incident.id, option: index } };
    const seen = { ...next, eventsSeen: [...(run.eventsSeen ?? []), incident.id] };
    return advance(seen, { title: `${incident.title}: ${choice.label}`, text: sentence(outcome) });
}
const DECK_WORDS = {
    office: { label: "Office Incident", text: "A short story with a choice." },
    landing: { label: "Landing", text: "A story on the stairs, with a choice." },
    wager: { label: "Office Pool", text: "Stake Petty Cash or HP on the odds.", chip: "A bet" },
    errand: { label: "Errand", text: "Take on a job that pays off at the door or on the next landing.", chip: "Pays off later" },
    "coffee-break": { label: "Coffee Break", text: "Three things to do with fifteen minutes." },
    door: { label: "The door", text: "Stairs or elevator, and any errand comes due." },
};
const KIND_WORDS = {
    rival: { label: STOP_KINDS.rival?.label ?? "Grudge match", text: "An optional grudge match: no Merit, and a loss costs HP, not the run.", chip: "Off the clock" },
    shop: { label: STOP_KINDS.shop?.label ?? "Merchant", text: "Spend Petty Cash on what the merchant has.", chip: "Petty Cash" },
    boon: { label: "Lucky find", text: "Something left lying around. Pick one of three." },
    infirmary: { label: STOP_KINDS.infirmary?.label ?? "Infirmary", text: "The nurse allows one: heal, Max HP or a shred." },
};
function routeStop(stop) {
    const words = (stop.kind === "event" ? DECK_WORDS[stop.deck ?? FLOOR_EVENT_DECK] : KIND_WORDS[stop.kind]) ?? { label: stop.kind, text: "" };
    const chip = stop.twist ? "Elite twist" : words.chip;
    return { kind: stop.kind === "event" ? stop.deck ?? stop.kind : stop.kind, label: words.label, text: words.text, ...(chip ? { chip } : {}) };
}
const layoutAt = (run, stop) => (stop?.kind === "fork" && stop.layout ? layoutById.get(stop.layout) ?? null : null);
/** The fork at this stop: its half floor, what it trades and both route cards. Null elsewhere. */
export function forkFor(run) {
    const stop = currentStop(run);
    const layout = layoutAt(run, stop);
    if (run.status !== "active" || !stop || !layout)
        return null;
    return { half: stop.half ?? 0, trade: layout.trade, lanes: layout.lanes.map((lane) => ({ id: lane.id, name: lane.name, stamp: lane.stamp, tags: [...lane.tags], prize: lane.prize, stops: lane.stops.map(routeStop) })) };
}
/** Take a route at the fork: the walk then skips the other one. */
export function chooseLane(run, lane) {
    const fork = forkFor(run);
    if (!fork || !fork.lanes.some((entry) => entry.id === lane))
        return run;
    return advance({ ...run, lanes: { ...run.lanes, [fork.half]: lane } });
}
// ---------- The merchant ----------
function stallFor(run) {
    const stop = currentStop(run);
    if (!stop || !spendsCash(stop.kind) || !SHOPS.length)
        return null;
    // After a purchase the stall is kept on the run so its sold list survives; before one, the stop's seed deals the
    // same stall every time.
    if (run.stall?.stop === run.stop)
        return run.stall;
    const rng = rngFor(run, 11);
    const shop = Math.floor(rng.next() * SHOPS.length);
    const stock = pickWeighted(rng, SHOPS[shop].stock, SHOPS[shop].offers);
    return { stop: run.stop, shop, offers: stock.map((entry) => ({ label: entry.label, price: entry.price, effects: dealFor(run, entry.effects, rng) })), sold: [] };
}
/** The merchant at this stop: who keeps it, the Petty Cash on hand and the offers (sold or affordable). Null elsewhere. */
export function shopFor(run) {
    const stall = run.status === "active" ? stallFor(run) : null;
    if (!stall)
        return null;
    const shop = SHOPS[stall.shop];
    const cash = pettyCash(run);
    return { name: shop.name, keeper: shop.keeper, text: shop.text, cash, offers: stall.offers.map((offer, index) => { const sold = stall.sold.includes(index); return { label: offer.label, text: effectWords(offer.effects), price: offer.price, sold, affordable: !sold && offer.price <= cash }; }) };
}
/** The run as if an offer at this merchant were bought (no checks): for valuing it. */
export function afterBuying(run, index) {
    const offer = stallFor(run)?.offers[index];
    return offer ? applyPlain(run, settleRunGamble(offer.effects, false).effects) : null;
}
/** Buy an offer: its price in Petty Cash, its effects filed. The run stays at the merchant. */
export function buyOffer(run, index) {
    const stall = run.status === "active" ? stallFor(run) : null;
    const offer = stall?.offers[index];
    if (!stall || !offer || stall.sold.includes(index) || offer.price > pettyCash(run))
        return run;
    const bought = applyPlain({ ...run, cash: pettyCash(run) - offer.price }, settleRunGamble(offer.effects, false).effects);
    return { ...bought, stall: { ...stall, sold: [...stall.sold, index] }, notice: { at: run.stop, title: `Bought: ${offer.label}`, text: sentence(effectWords(offer.effects)) } };
}
/** Leave the merchant and move on. */
export function leaveShop(run) {
    return run.status === "active" && spendsCash(currentStop(run)?.kind) ? advance(run) : run;
}
// ---------- The Infirmary ----------
const infirmaryChoices = (run) => { const rng = rngFor(run, 16); return INFIRMARY.choices.map((choice) => ({ label: choice.label, effects: dealFor(run, choice.effects, rng) })); };
/** The Infirmary's choices at this stop (Rest, Stretch, Tidy: content/field-test.json infirmary). Null elsewhere. */
export function infirmaryFor(run) {
    const stop = currentStop(run);
    if (run.status !== "active" || stop?.kind !== "infirmary")
        return null;
    return { title: STOP_KINDS.infirmary?.label ?? "Infirmary", text: "The nurse allows one thing before you go back out.", choices: infirmaryChoices(run).map((choice) => ({ ...choice, summary: effectWords(choice.effects) })) };
}
/** Make the Infirmary's choice and move on. */
export function chooseInfirmary(run, index) {
    const choice = infirmaryFor(run)?.choices[index];
    if (!choice)
        return run;
    return advance(applyPlain(run, settleRunGamble(choice.effects, false).effects), { title: `Infirmary: ${choice.label}`, text: sentence(choice.summary) });
}
