// Lost & Found at the Pack Counter (app/collection/lost-and-found-pack.ts): today's found pack face down in a tray, one
// blind pick, then the pick plays the real pack opening (PackCeremony) and the rest of the tray turns face up.
// Hidden while packs.json earnRules.lostAndFound is off, and for a read-only record or Open Dojo (nothing is filed).
import { useMemo, useRef, useState } from "react";
import packsJson from "../data/packs-rules.json" with { type: "json" };
import { careerStore, economy, type CareerState } from "../career/career";
import { saveStorage } from "../platform/save-store.ts";
import { usePaperToast } from "../ui/paper-toast-context";
import { collectionSeriesName, entryFor, imageFor, useCollectionFaces, CollectionCardArt } from "./collection-shelf";
import { claimSlot, claimedToday, filedMatchToday, foundPack, localDay, lostAndFoundGrant, pickedInCareer, picksPerDay, readRecord, WAITING_NOTE, type LostAndFoundEconomy } from "./lost-and-found-pack.ts";
import { PackCeremony } from "./pack-ceremony";
import { packReveal, type PackReveal } from "./pack-reveal";
import "./lost-and-found.css";

const PICKS = picksPerDay(packsJson.earnRules);
/** The engine's match modes (packs.json earnRules.modes): a receipt in one of them is a filed match. */
export const MATCH_MODES = packsJson.earnRules.modes.map((entry) => entry.mode);
const opener = economy as unknown as LostAndFoundEconomy<CareerState>;
/** The pick refused because the career already took today's (perhaps on another device), or for any other reason. */
const TAKEN_TOAST = { kind: "warning", eyebrow: "Lost & Found", title: "Already picked today", message: "Today's pick was taken, perhaps on another device. The locker opens again tomorrow.", duration: 3600 } as const;
const STUCK_TOAST = { kind: "warning", eyebrow: "Lost & Found", title: "The locker sticks", message: "Nothing was filed. Try again in a moment.", duration: 3600 } as const;
const seriesName = (id: string) => collectionSeriesName(economy.boosters.find((pack) => pack.id === id)?.name ?? "");

export function LostAndFound({ state, readOnly }: { state: CareerState; readOnly: boolean }) {
  const [record, setRecord] = useState(() => readRecord(saveStorage));
  const [ceremony, setCeremony] = useState<(PackReveal & { card: string }) | null>(null);
  const faces = useCollectionFaces();
  const toast = usePaperToast();
  const trayRef = useRef<HTMLDivElement>(null);
  const day = localDay(new Date());
  const done = claimedToday(record, day);
  const open = filedMatchToday(state.receipts, MATCH_MODES, day);
  // Re-derived while unclaimed: the same day, salt and collection always lay out the same tray.
  const pack = useMemo(() => (done || PICKS < 1 ? null : foundPack(opener, state, day, record.salt)), [done, state, day, record.salt]);
  // Taken on another install: this one has no tray to show, so the locker stays shut until tomorrow.
  if (PICKS < 1 || readOnly || state.openDojo || (!done && pickedInCareer(state.claimedGrants, day))) return null;
  const tray = done ? record.claimed : pack;
  if (!tray) return null;

  const pick = (slot: number) => {
    const claimedBefore = careerStore.get().state?.claimedSeries ?? [];
    const result = claimSlot(record, pack, slot, { storage: saveStorage, picks: PICKS, matchFiledToday: open, file: (card) => !careerStore.claimCard(card, { grantId: lostAndFoundGrant(day) }).error });
    const after = careerStore.get().state;
    if (result.error || !result.card || !after) {
      toast(pickedInCareer(after?.claimedGrants, day) ? TAKEN_TOAST : STUCK_TOAST);
      return;
    }
    setRecord(result.record);
    setCeremony({ ...packReveal(after, tray.seriesId, [result.card], [], claimedBefore), card: result.card });
  };

  return <section className="lost-found" aria-labelledby="lost-found-title">
    <span className="lost-found-tape" aria-hidden="true" />
    <div className="lost-found-head">
      <span className="eyebrow">Lost &amp; Found</span>
      <h3 id="lost-found-title">{tray.owner}'s locker</h3>
      <p>{done
        ? <>You took one. The rest go back until tomorrow.</>
        : open ? <>An opened {seriesName(tray.seriesId)} pack, face down and shuffled. Take one, sight unseen.</>
          : <>An opened {seriesName(tray.seriesId)} pack, face down and shuffled. The locker opens after you file today's first match.</>}</p>
    </div>
    <div className="lost-found-tray" ref={trayRef} role="group" aria-label={done ? "Today's tray, turned face up" : "Today's tray: pick one card"}>
      {tray.cards.map((card, slot) => {
        const mine = done && record.claimed?.picked === slot;
        return done
          ? <figure key={slot} className={`lost-found-slot is-face-up${mine ? " is-mine" : ""}`} tabIndex={mine ? -1 : undefined}>
            <CollectionCardArt cardKey={card} faces={faces} size="sm" />
            <figcaption>{mine ? <b className="lost-found-stamp">Yours</b> : <span>Left</span>}</figcaption>
          </figure>
          : <button key={slot} type="button" className="lost-found-slot lost-found-back" disabled={!open} onClick={() => pick(slot)} aria-label={open ? `Take card ${slot + 1} of ${tray.cards.length}, face down` : `Card ${slot + 1} of ${tray.cards.length}, face down: ${WAITING_NOTE.toLowerCase()}`}>
            <span aria-hidden="true">Inter-office</span>
          </button>;
      })}
    </div>
    <p className="lost-found-foot">{done ? "Tomorrow, another locker." : open ? "One pick a day. No tickets spent." : `${WAITING_NOTE}. One pick a day, no tickets spent.`}</p>
    {ceremony && <PackCeremony source={{ id: "lost-and-found", kind: "booster", name: "Lost & Found", tagline: `Found in ${tray.owner}'s locker.`, catalogIds: [ceremony.card] }}
      cards={[entryFor(ceremony.card)]} packNumber={1} remaining={0} mode="career" daily plan={ceremony.plan} completion={ceremony.completion}
      imageUrlFor={(card) => imageFor(card.catalogId)}
      artFor={(card) => imageFor(card.catalogId)}
      faceFor={(card) => faces ? <CollectionCardArt cardKey={card.catalogId} faces={faces} size="md" /> : null}
      onKeepGoing={() => undefined} onDone={() => setCeremony(null)}
      returnFocus={() => trayRef.current?.querySelector<HTMLElement>(".is-mine") ?? null} />}
  </section>;
}
