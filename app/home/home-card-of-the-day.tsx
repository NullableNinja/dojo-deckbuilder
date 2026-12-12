// Home's Card of the Day, from the Second Printing: the Card Library's main catalog (content/edition-policy.json). The Second
// Printing's cards are a large file, so they load only when the section comes near the screen. Today's card is kept on
// this device once drawn, so a return visit shows it at once (outside UX review, point 4); a first visit shows a paper
// skeleton, and a failed load says so with a retry instead of waiting for ever. The same day picks the same card for
// everyone (app/today/daily-card.ts).
import { useCallback, useEffect, useRef, useState } from "react";
import { CardFace, type FaceCard } from "../cards/card-face";
import { DailyClaim } from "../today/daily-claim";
import { useModeAccess } from "../play/mode-gate";
import { dayNumber, pickBySeed } from "../today/daily-card";
import { navigate } from "../shell/routing";
import { saveKey, saveStorage } from "../platform/save-store.ts";
import type { CardEntry } from "../shell/search";
import { softFailure } from "../platform/soft-failure.ts";

type DailyCard = FaceCard & { designType: string };
/** Fighters and Boss pieces are not filings; they are never the Card of the Day. */
const featurable = (card: DailyCard) => card.designType !== "Fighter" && card.designType !== "Boss";
const claimKey = (card: DailyCard) => `SP:${card.catalogId}`;

/** Today's card, kept on this device so Home can show it before the large file arrives. */
const COTD_CACHE_KEY = "paper-fu-cotd-v1";
type CachedCard = { day: number; card: DailyCard };

function readCachedCard(day: number): DailyCard | null {
  try {
    const cached = JSON.parse(saveStorage.getItem(saveKey(COTD_CACHE_KEY)) ?? "null") as CachedCard | null;
    return cached?.day === day && cached.card?.catalogId ? cached.card : null;
  } catch { return null; }
}

function writeCachedCard(day: number, card: DailyCard) {
  try { saveStorage.setItem(saveKey(COTD_CACHE_KEY), JSON.stringify({ day, card } satisfies CachedCard)); } catch { /* storage full or blocked: no cache */ }
}

type Load = { cards: DailyCard[] | null; failed: boolean; retry: () => void };

function useSecondPrintingCards(near: boolean): Load {
  const [cards, setCards] = useState<DailyCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!near || cards) return;
    let live = true;
    setFailed(false);
    import("../../content/editions/second-printing/cards.json")
      .then((module) => { if (live) setCards((module.default as unknown as { cards: DailyCard[] }).cards.filter(featurable)); })
      .catch((error) => { softFailure("card-of-the-day-load", error); if (live) setFailed(true); });
    return () => { live = false; };
  }, [near, cards, attempt]);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  return { cards, failed, retry };
}

/** True once the element is within a screen or so of the viewport (at once where IntersectionObserver is missing). */
function useNearScreen<T extends Element>() {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near) return;
    if (typeof IntersectionObserver === "undefined" || !ref.current) { setNear(true); return; }
    const observer = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) setNear(true); }, { rootMargin: "800px 0px" });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [near]);
  return [ref, near] as const;
}

/**
 * `inFolder`: inside Home's lower folder on a phone (app/home/home-folder.tsx). The folder tab names it, so the heading is
 * the card's name, and the card prints small beside its words instead of a whole screen tall.
 */
export function HomeCardOfTheDay({ onBrowse, inFolder = false }: { onBrowse: () => void; inFolder?: boolean }) {
  const [ref, near] = useNearScreen<HTMLElement>();
  const libraryOpen = useModeAccess().forMode("card-library")?.open !== false;
  const { cards, failed, retry } = useSecondPrintingCards(near);
  const [today] = useState(dayNumber);
  const [cached] = useState(() => readCachedCard(today));
  const [seed, setSeed] = useState(today);
  const card = cards?.length ? pickBySeed(cards, seed) : seed === today ? cached : null;
  useEffect(() => { if (cards?.length && seed === today) writeCachedCard(today, pickBySeed(cards, today)); }, [cards, seed, today]);
  const open = () => card && navigate({ page: "cards", edition: "second-printing", cardId: card.catalogId });
  // The claim works on collection keys: Second Printing cards are filed as "SP:" + catalog ID.
  const entry = card ? { id: claimKey(card), catalogId: claimKey(card), name: card.name, cardType: card.designType } as unknown as CardEntry : null;
  const waiting = !card && !failed;
  return <section ref={ref} className={inFolder ? "cotd is-in-folder" : "shell home-block cotd"} aria-labelledby="cotd-title" aria-busy={waiting}>
    <div className="cotd-card">
      {card && !libraryOpen
        ? <div className="cotd-print cotd-print--face" key={card.catalogId} data-card-motion="fold-in"><CardFace card={card} stampKey={claimKey(card)} /></div>
        : card
        ? <button type="button" className="cotd-print cotd-print--face" key={card.catalogId} data-card-motion="fold-in" onClick={open} aria-label={`Open ${card.name} in the Card Library`}><CardFace card={card} stampKey={claimKey(card)} /></button>
        : <div className={`cotd-print cotd-print--pending${failed ? " is-failed" : ""}`} aria-hidden="true"><i /><i /><i /><i /></div>}
      <span className="cotd-pin" aria-hidden="true" />
    </div>
    <div className="cotd-copy">
      {!inFolder && <span className="home-block-tab" aria-hidden="true" />}
      {inFolder
        ? <h3 id="cotd-title"><span className="sr-only">Card of the day: </span>{card ? card.name : failed ? "File not found" : <span className="sr-only">loading today's card</span>}</h3>
        : <h2 id="cotd-title">Card of the day{card ? <>: <em>{card.name}</em></> : failed ? <>: <em>file not found</em></> : <span className="sr-only">: loading today's card</span>}</h2>}
      {card ? <p>{card.flavorText || card.rulesText || "Filed, stamped and ready for the mat."}</p>
        : failed ? <p>The records room did not answer. Check your connection and try again.</p>
        : <p className="cotd-skeleton" aria-hidden="true"><i /><i /></p>}
      {card && inFolder && <span className="cotd-type">{card.designType}</span>}
      {card && !inFolder && <dl><div><dt>Type</dt><dd>{card.designType}</dd></div><div><dt>Filing</dt><dd>{card.catalogId}</dd></div></dl>}
      {card && entry && seed === today && <DailyClaim card={entry} imageUrlFor={() => ""} faceFor={() => <CardFace card={card} />} openRoute={{ page: "cards", edition: "second-printing", cardId: card.catalogId }} />}
      <div className="cotd-actions">
        {failed ? <button type="button" className="button primary" onClick={retry}>Try again <span aria-hidden="true">↻</span></button>
          : <button type="button" className="button primary" disabled={!cards?.length} onClick={() => setSeed((current) => current + 1)}>Draw another <span aria-hidden="true">↻</span></button>}
        {libraryOpen && <button type="button" className="button ghost" onClick={onBrowse}>Browse the Card Library</button>}
      </div>
    </div>
  </section>;
}
