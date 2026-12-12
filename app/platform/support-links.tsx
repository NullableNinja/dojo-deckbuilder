// The ways to support the game on screen (app/platform/support.ts): a permanent row at the foot of the Desk, a small line on the
// ID card, a note in the Field Manual, and the gentle "Coffee break?" slip on Home. All hidden while no support page
// is set. Plain links that open a new tab with no referrer; nothing loads from the coffee site until one is followed.
import { useEffect, useState } from "react";
import { COFFEE_RECORD, SUPPORT_URL, SUPPORT_WORDS, coffeeSlipDue, parseCoffeeRecord, type CoffeeRecord } from "./support";
import { saveKey, saveStorage, visitStorage } from "./save-store";
import { careerStore } from "../career/career";
import "./support-links.css";

type Variant = "desk" | "card" | "manual";

/** A plain link to the support page, or nothing while none is set. */
export function CoffeeLink({ variant }: { variant: Variant }) {
  if (!SUPPORT_URL) return null;
  return <a className={`coffee-link coffee-link--${variant}`} href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">
    <span className="coffee-cup" aria-hidden="true">{SUPPORT_WORDS.cup}</span>
    <span>{SUPPORT_WORDS.line}</span>
    <span className="sr-only"> (opens Buy Me a Coffee in a new tab)</span>
    <i aria-hidden="true">↗</i>
  </a>;
}

const KEY = saveKey(COFFEE_RECORD);
const VISIT_KEY = saveKey("coffee-visit-start");

/** When this visit began (kept for the tab, so a reload is the same visit). */
function visitStart(now: number) {
  try {
    const kept = Number(visitStorage.getItem(VISIT_KEY));
    if (kept > 0) return kept;
    visitStorage.setItem(VISIT_KEY, String(now));
  } catch { /* storage blocked: this load is the visit */ }
  return now;
}
const readCoffee = () => { try { return parseCoffeeRecord(saveStorage.getItem(KEY)); } catch { /* storage blocked or the record unreadable: use the fallback */ return null; } };
const writeCoffee = (record: CoffeeRecord) => { try { saveStorage.setItem(KEY, JSON.stringify(record)); } catch { /* storage blocked */ } };

/** Home's "Coffee break?" slip: never in the first visit, only after a few finished matches, at most once a fortnight. */
export function CoffeeSlip() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!SUPPORT_URL) return;
    const now = Date.now();
    const started = visitStart(now);
    const record = readCoffee();
    const stats = careerStore.get().state?.stats;
    const finishedMatches = (stats?.wins ?? 0) + (stats?.losses ?? 0);
    if (!record) { writeCoffee({ firstSeen: now, lastShown: null }); return; } // first seen now: never this visit
    if (!coffeeSlipDue({ url: SUPPORT_URL, record, visitStart: started, finishedMatches, now })) return;
    writeCoffee({ ...record, lastShown: now }); // shown once; the next chance is in 14 days
    setShown(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!shown || !SUPPORT_URL) return null;
  return <aside className="shell coffee-slip" aria-labelledby="coffee-slip-title">
    <span className="coffee-slip-tape" aria-hidden="true" />
    <span className="coffee-cup coffee-slip-cup" aria-hidden="true">{SUPPORT_WORDS.cup}</span>
    <div>
      <h2 id="coffee-slip-title">{SUPPORT_WORDS.slipTitle}</h2>
      <p>{SUPPORT_WORDS.slipBody}</p>
      <div className="coffee-slip-actions">
        <a className="button primary" href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">{SUPPORT_WORDS.link} <span aria-hidden="true">↗</span><span className="sr-only"> (opens a new tab)</span></a>
        <button type="button" className="button ghost" onClick={() => setShown(false)}>Not now</button>
      </div>
    </div>
  </aside>;
}
