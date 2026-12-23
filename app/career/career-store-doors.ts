// The career store's doors that pay no Merit (app/career/career.ts keeps the reward door and every payer behind it):
// the ways a page changes what the career holds (packs, foils, cards) and its own settings and spending (Open Dojo,
// modes played, hours away, the Supply Cabinet). Each is built on the store's core (read the career, apply a change and
// save it) and the economy, which owns every rule. The empty payroll and the filing day are shared with the door.
import { calendarDay, filedDate } from "./filed-day.ts";
import type { CareerSnapshot, CareerState, Economy, Payroll } from "./career.ts";

/** What the store's doors are built on. */
export type StoreCore = {
  economy: Economy;
  get(): CareerSnapshot;
  /** Apply a change to a working career, save it (write-ahead) and tell subscribers; the career as it now stands. */
  update(change: (state: CareerState) => CareerState, changedBy?: CareerSnapshot["changedBy"]): CareerState | null;
  now(): Date;
  random(): number;
};

export function emptyPayroll(reason: Payroll["reason"]): Payroll {
  return { eligible: false, reason, lines: [], merit: 0, tickets: 0, stubs: 0, levelBefore: 0, levelAfter: 0, levels: [], stubsExchanged: 0, ticketsConverted: 0, meritFromTickets: 0, unlocked: { characters: [], bosses: [] } };
}

export const notACareer = (status: CareerSnapshot["status"]) => emptyPayroll(status === "everything" ? "unlock-everything" : "no-career");

/** The day a change is filed on: the clock's, never before the career's latest day filed (app/today/local-day.ts). */
export const filedDay = (state: CareerState, date: Date) => calendarDay(filedDate(date, state.latestDay));

type Shop = { buy(state: CareerState, itemId: string, receipt: { id: string; at: string | null }): { state: CareerState; error: string | null } };

/** The career's collection, changed: packs opened, foils awarded and drawn, cards claimed outside a pack. */
export function collectionDoors({ economy, get, update, now }: StoreCore) {
  const noCareer = () => (get().status === "career" ? null : "no-career");
  return {
    openBooster(seriesId: string, options: { grantId?: string | null } = {}) {
      let result: { cards: string[]; foils: string[]; error: string | null } = { cards: [], foils: [], error: noCareer() };
      update((state) => {
        const opened = economy.openBooster(state, seriesId, now().toISOString(), options);
        result = { cards: opened.cards, foils: opened.foils ?? [], error: opened.error };
        return opened.error ? state : opened.state;
      });
      return result;
    },
    /**
     * A foil earned outside packs (finishing a fighter's campaign: a foil of that fighter's character card). Cosmetic,
     * granted once: a second award of the same card changes nothing. False when there is no career to hold it.
     */
    awardFoil(key: string) {
      let awarded = false;
      update((state) => {
        if ((state.foils ?? []).includes(key)) return state;
        awarded = true;
        return { ...state, foils: [...(state.foils ?? []), key] };
      });
      return awarded;
    },
    /** Spend a Foil Sheet: one foil from every card not yet held in foil, seeded, never a repeat. */
    drawFoil() {
      let result: { foils: string[]; error: string | null } = { foils: [], error: noCareer() };
      update((state) => {
        const drawn = economy.drawFoil(state, now().toISOString());
        result = { foils: drawn.foils, error: drawn.error };
        return drawn.error ? state : drawn.state;
      });
      return result;
    },
    /** File one card outside a booster (Lost & Found's pick); a `grantId` makes it once per career. */
    claimCard(catalogId: string, options: { grantId?: string | null } = {}) {
      let result: { cards: string[]; error: string | null } = { cards: [], error: noCareer() };
      update((state) => { const claimed = economy.claimCard(state, catalogId, options); result = { cards: claimed.cards, error: claimed.error }; return claimed.error ? state : claimed.state; });
      return result;
    },
  };
}

/** The career's own settings and spending: Open Dojo, the modes it has played, hours banked away, Supply Cabinet buys. */
export function accountDoors({ economy, get, update, now, random }: StoreCore) {
  const noCareer = () => (get().status === "career" ? null : "no-career");
  return {
    setOpenDojo(on: boolean) { return update((state) => (state.openDojo === on ? state : { ...state, openDojo: on })); },
    /** Note that the player has played a mode, so it stays open for them whatever the table says later. */
    noteModesUsed(modes: string[]) {
      return update((state) => {
        const fresh = modes.filter((mode) => !(state.modesUsed ?? []).includes(mode));
        return fresh.length ? { ...state, modesUsed: [...(state.modesUsed ?? []), ...fresh].sort() } : state;
      });
    },
    /** Bank whole hours away as Paid Time Off (app/career/away.ts). Returns what was added. */
    creditPaidTimeOff(hours: number): number {
      let credited = 0;
      update((state) => {
        const banked = economy.applyPaidTimeOffHours(state, hours);
        credited = banked.credited;
        return banked.state;
      });
      return credited;
    },
    /** Buy one Supply Cabinet item (engine/economy/shop.mjs): the receipt is saved before anything animates. */
    buy(itemId: string, shop: Shop) {
      let error: string | null = noCareer();
      update((state) => {
        const at = now().toISOString();
        const bought = shop.buy(state, itemId, { id: `${at}:${itemId}:${Math.floor(random() * 2 ** 32).toString(16)}`, at });
        error = bought.error;
        return bought.error ? state : bought.state;
      });
      return { error };
    },
  };
}
