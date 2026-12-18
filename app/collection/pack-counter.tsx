// The Pack Counter (docs/collection-packs-plan.md, section 3.1): the one place packs are opened. One hero panel for the
// chosen series (its name, "18 / 43 filed" on a segmented bar, the next unlock, the paper-bag booster and one button),
// and a row of small bags to choose another series (a radio group: arrow keys on a keyboard, a swipe on a phone). The
// pack is filed before the opening plays (app/career/career.ts), so the ceremony can never lose it.
import { useRef, useState, type KeyboardEvent } from "react";
import { careerStore, economy, TICKET, type CareerState, type SeriesStatus } from "../career/career";
import { plural } from "../career/career-labels";
import { cardName, collectionSeriesName, entryFor, imageFor, libraryRoute, seriesKeys, useCollectionFaces, CollectionCardArt } from "./collection-shelf";
import { LostAndFound } from "./lost-and-found";
import { PackCeremony } from "./pack-ceremony";
import { packReveal, type PackReveal } from "./pack-reveal";
import { PaperBag } from "./paper-bag";
import { usePaperToast } from "../ui/paper-toast-context";
import { navigate, replaceRoute, serializeRoute } from "../shell/routing";
import { visitStorage } from "../platform/save-store.ts";
import { shortRewardLabel } from "./series-certificates";
import { BLOCKER_TEXT, buyItem, cashLabel, shop } from "./shop";
import { saveKey } from "../platform/save-manifest.ts";
import { defineRecord } from "../platform/save-record.ts";
import { FileSheet } from "../ui/file-sheet";
import "./pack-counter.css";

const SERIES_KEY = saveKey("paper-fu-pack-counter-series");
const PACK_ITEM = shop.items.find((item) => item.kind === TICKET);
const SEGMENTS = 12;

type Opened = PackReveal & { seriesId: string; keys: string[]; foils: string[]; serial: number };
type CounterAction =
  | { kind: "open"; label: string; note: string }
  | { kind: "buy"; label: string; note: string }
  | { kind: "earn"; label: string; note: string }
  | { kind: "none"; label: string; note: string };

/** The series last chosen this visit, stored as its bare id (no JSON). Blocked storage: chosen for this page only. */
const chosenSeriesRecord = defineRecord<string | null>({
  key: SERIES_KEY, version: 1, empty: () => null,
  deserialize: (text) => text, serialize: (id) => id ?? "", parse: (value) => typeof value === "string" ? value : null,
});
const readSeries = () => chosenSeriesRecord.peek(visitStorage);
const keepSeries = (id: string) => { chosenSeriesRecord.write(id, visitStorage); };

/** What the counter's one button does for this series right now. */
function counterAction(state: CareerState, series: SeriesStatus, readOnly: boolean): CounterAction {
  const tickets = state.wallet[TICKET] ?? 0;
  if (readOnly) return { kind: "none", label: "Open pack", note: "This record is read-only on this device" };
  if (state.openDojo) return { kind: "none", label: "Open pack", note: "Open Dojo is on: switch it off in Personal Settings" };
  if (!series.unlocked) return { kind: "none", label: `Opens at Level ${series.unlockLevel}`, note: "Keep playing to open this series" };
  // A finished series sells no more packs: foils come from Foil Sheets (app/collection/foil-draw.tsx), never from tickets.
  if (series.complete) return { kind: "none", label: "Collected", note: series.gilded ? "Every card collected, every foil too" : "Every card collected" };
  if (tickets > 0) return { kind: "open", label: "Open for 1 ticket", note: `${plural(tickets, "Booster Ticket")} available` };
  if (PACK_ITEM && !shop.buyBlocker(state, PACK_ITEM.id)) return { kind: "buy", label: `Buy a pack · ${cashLabel(PACK_ITEM.price)}`, note: "Opened straight away" };
  return { kind: "earn", label: "Earn in Quick Duel", note: "Play your own turns and win to earn a Booster Ticket" };
}

/** The first reward a series pays, in a few words: "The Nerfhammer", "1 Gold Star". */
const nextUnlock = (series: SeriesStatus) => (series.rewards[0] ? shortRewardLabel(series.rewards[0]) : null);
/** What filing the whole series unlocks, said as the goal under the meter (UX-15): "Collect all 62 to unlock Mr. Clip". */
const completionGoal = (series: SeriesStatus) => {
  const reward = series.completionReward;
  if (!reward || series.complete) return null;
  const name = shortRewardLabel(reward);
  return reward.kind === "unlock-character" ? `Collect all ${series.total} to unlock fighter ${name}` : `Collect all ${series.total} to unlock ${name}`;
};

function SegmentedBar({ owned, total, label }: { owned: number; total: number; label: string }) {
  const lit = total ? Math.round((owned / total) * SEGMENTS) : 0;
  return <div className="pack-counter-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={owned}>
    {Array.from({ length: SEGMENTS }, (_, index) => <i key={index} className={index < lit ? "is-lit" : ""} />)}
  </div>;
}

/** The small bags: a radio group, arrow keys move and choose. */
function SeriesPicker({ series, chosen, onChoose }: { series: SeriesStatus[]; chosen: string; onChoose: (id: string) => void }) {
  const [isList, setList] = useState(false);
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = series[(index + step + series.length) % series.length];
    onChoose(next.id);
    (event.currentTarget.parentElement?.querySelector(`[data-series="${next.id}"]`) as HTMLElement | null)?.focus();
  };
  return <div className="pack-counter-series">
    <button type="button" className="button ghost" aria-pressed={isList} onClick={() => setList(!isList)}>Series list</button>
    <div className={`pack-counter-picker${isList ? " is-list" : ""}`} role="radiogroup" aria-label="Choose a series">
    {series.map((entry, index) => <button key={entry.id} type="button" role="radio" data-series={entry.id} aria-checked={entry.id === chosen} tabIndex={entry.id === chosen ? 0 : -1}
      className={`${entry.unlocked ? "" : "is-locked"}${entry.complete ? " is-complete" : ""}`} onClick={() => onChoose(entry.id)} onKeyDown={(event) => move(event, index)}>
      {!isList && <PaperBag name={collectionSeriesName(entry.name)} size="sm" look={entry.look} />}
      <b>{collectionSeriesName(entry.name)}</b>
      <small>{!entry.unlocked ? `Locked · Level ${entry.unlockLevel}` : entry.complete ? "Complete" : `${entry.owned}/${entry.total} collected`}</small>
    </button>)}
    </div>
  </div>;
}

/** Opening a pack (buying one first when asked): the pack is filed, then its ceremony is shown; a refusal is a toast. */
function usePackOpening() {
  const [opened, setOpened] = useState<Opened | null>(null);
  const toast = usePaperToast();

  function open(seriesId: string) {
    const claimedBefore = careerStore.get().state?.claimedSeries ?? [];
    const result = careerStore.openBooster(seriesId);
    const after = careerStore.get().state;
    if (result.error || !after) {
      toast({ kind: "warning", eyebrow: "Pack Counter", title: "The pack stays sealed", message: result.error === "no-ticket" ? "You need a Booster Ticket." : "Try again in a moment.", duration: 3600 });
      return;
    }
    setOpened({ ...packReveal(after, seriesId, result.cards, result.foils, claimedBefore), seriesId, keys: result.cards, foils: result.foils, serial: after.packSerial });
  }

  function buyAndOpen(seriesId: string) {
    if (!PACK_ITEM) return;
    const bought = buyItem(PACK_ITEM.id);
    if (bought.error) { toast({ kind: "warning", eyebrow: "Supply Cabinet", title: "Not bought", message: BLOCKER_TEXT[bought.error], duration: 4200 }); return; }
    open(seriesId);
  }

  return { opened, open, buyAndOpen, close: () => setOpened(null) };
}

/** The chosen series: its name, filed count, next unlock, the counter's one button and the paper-bag booster. */
function CounterHero({ chosen, action, tickets, cash, onAct }: { chosen: SeriesStatus; action: CounterAction; tickets: number; cash: number; onAct: () => void }) {
  const name = collectionSeriesName(chosen.name), unlock = nextUnlock(chosen), goal = completionGoal(chosen);
  const packSize = Math.min(chosen.cardsPerPack, chosen.total - chosen.owned);
  return <div className="pack-counter-hero">
    <div className="pack-counter-copy">
      <span className="eyebrow">Pack Counter</span>
      <h2 id="pack-counter-title">{name}</h2>
      <p className="pack-counter-count"><b>{chosen.owned} / {chosen.total}</b> collected{chosen.foils ? ` · ${plural(chosen.foils, "foil")}` : ""}</p>
      <SegmentedBar owned={chosen.owned} total={chosen.total} label={`${name}: ${chosen.owned} of ${chosen.total} collected`} />
      {goal ? <p className="pack-counter-next pack-counter-goal">{goal}</p> : unlock && <p className="pack-counter-next">{chosen.complete ? "Paid" : "Next unlock"} · <b>{unlock}</b></p>}
      <p className="pack-counter-next pack-counter-wallet" aria-label="Collection wallet" id="pack-counter-ticket-balance">
        <span>{plural(tickets, "Booster Ticket")} available</span><span>{cashLabel(cash)} available</span>
      </p>
    </div>
    <div className="pack-counter-bag"><PaperBag name={name} note={packSize ? `${plural(packSize, "card")} you do not own` : "Every card collected"} look={chosen.look} /></div>
    <button type="button" className={`button primary pack-counter-open${action.kind === "open" ? " is-one-line" : ""}`} onClick={onAct} disabled={action.kind === "none"} aria-describedby={action.kind === "open" ? "pack-counter-ticket-balance" : undefined}>
      <span>{action.label} {action.kind !== "none" && <span aria-hidden="true">→</span>}</span>
      {action.kind !== "open" && <small>{action.note}</small>}
    </button>
  </div>;
}

export function PackCounter({ series, state, readOnly, seriesId }: { series: SeriesStatus[]; state: CareerState; readOnly: boolean; seriesId?: string }) {
  const [chosenId, setChosenId] = useState(readSeries);
  const [reviewingMissing, setReviewingMissing] = useState(false);
  const { opened, open, buyAndOpen, close } = usePackOpening();
  const faces = useCollectionFaces();
  // The pack that finishes a series disables the Open button, so closing hands focus to the chosen series instead.
  const counterRef = useRef<HTMLElement>(null);
  const fallback = series.find((entry) => entry.unlocked && !entry.complete) ?? series.find((entry) => !entry.complete) ?? series[0];
  const chosen = series.find((entry) => entry.id === (seriesId ?? chosenId)) ?? fallback;
  if (!chosen) return null;
  const action = counterAction(state, chosen, readOnly);
  const tickets = state.wallet[TICKET] ?? 0;
  const cash = shop.balance(state).left;
  const remaining = Math.max(0, chosen.total - chosen.owned);
  const ownedCards = reviewingMissing ? economy.ownedCards(state) : null;
  const missingCards = ownedCards ? seriesKeys(chosen.id).filter((key) => !ownedCards.has(key)) : [];
  const choose = (id: string) => { setChosenId(id); keepSeries(id); if (seriesId) replaceRoute({ page: "collection", tab: "packs", seriesId: id }); };

  const act = () => {
    if (action.kind === "open") open(chosen.id);
    else if (action.kind === "buy") buyAndOpen(chosen.id);
    else if (action.kind === "earn") navigate({ page: "playtest", format: "quick-duel" });
  };
  const live = opened ? economy.seriesStatus(careerStore.get().state ?? state).find((entry) => entry.id === opened.seriesId) : null;
  const source = opened ? economy.boosters.find((pack) => pack.id === opened.seriesId) : null;

  return <section className="pack-counter" aria-labelledby="pack-counter-title" ref={counterRef}>
    <CounterHero chosen={chosen} action={action} tickets={tickets} cash={cash} onAct={act} />
    <div className="pack-counter-next-actions">
      {remaining > 0 && <button type="button" className="button ghost" aria-haspopup="dialog" onClick={() => setReviewingMissing(true)}>{remaining} missing · View cards</button>}
      <a className="button ghost" href={serializeRoute({ page: "manual", tab: "rewards", entry: "booster-ticket" })}>How to earn tickets</a>
    </div>
    <FileSheet open={reviewingMissing} onClose={() => setReviewingMissing(false)} eyebrow={collectionSeriesName(chosen.name)} title="Missing from your collection">
      <p>{remaining ? `A pack contains up to ${plural(chosen.cardsPerPack, "new card")} from this list.` : "You have collected every card in this series."}</p>
      <ul className="pack-counter-missing">{missingCards.map((key) => <li key={key}><a href={serializeRoute(libraryRoute(key))}>{cardName(key)}</a></li>)}</ul>
    </FileSheet>
    <SeriesPicker series={series} chosen={chosen.id} onChoose={choose} />
    <LostAndFound state={state} readOnly={readOnly} />
    {opened && source && live && <PackCeremony key={opened.serial}
      source={{ id: source.id, kind: "booster", name: collectionSeriesName(source.name), tagline: source.tagline, catalogIds: source.cards.map((card) => card.catalogId), look: live.look }}
      cards={opened.keys.map(entryFor)} packNumber={opened.serial} mode="career"
      remaining={live.total - live.owned} progress={{ owned: live.owned, total: live.total }}
      tickets={careerStore.get().state?.wallet[TICKET] ?? 0} foils={opened.foils} plan={opened.plan} completion={opened.completion}
      imageUrlFor={(card) => imageFor(card.catalogId)}
      artFor={(card) => imageFor(card.catalogId)}
      faceFor={(card) => faces ? <CollectionCardArt cardKey={card.catalogId} faces={faces} size="md" /> : null}
      onKeepGoing={() => open(opened.seriesId)} onDone={close}
      returnFocus={() => counterRef.current?.querySelector<HTMLElement>(".pack-counter-open:not(:disabled), .pack-counter-picker [aria-checked=\"true\"]") ?? null} />}
  </section>;
}
