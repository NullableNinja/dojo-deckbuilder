// Card Library page: one set of cards (cut-over M12). The heading, the way to the Pack Counter and the Dojo Binder live
// here; the cards themselves, their filters and the Dossier are app/cards/printing-page.tsx. Fighters are browsed in
// the Personnel Files, packs are opened at the Collection's Pack Counter.
import { Suspense, useEffect, useState } from "react";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { PERSONAL_STORAGE_KEYS, readBinderCards, writeStoredList } from "../career/personal-record";
import { navigate, serializeRoute } from "../shell/routing";
import { SectionHeader } from "../ui/section-header";
import { useMediaQuery } from "../ui/use-media-query";
import { ReturnToMatch } from "../learn/reference-links";
import "./card-library.css";

const LibraryCards = lazyWithRetry(() => import("./printing-page"));

/** The Dojo Binder: cards saved on this device, by collection key. */
function useBinder() {
  const [savedIds, setSavedIds] = useState(readBinderCards);
  useEffect(() => {
    writeStoredList(PERSONAL_STORAGE_KEYS.binder, savedIds);
  }, [savedIds]);
  const toggle = (key: string) => setSavedIds((current) => {
    const next = new Set(current);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  return { savedIds, toggle };
}

const COMPACT_MEDIA = "(max-width: 860px), (max-width: 1000px) and (max-height: 500px) and (orientation: landscape)";

/** On a phone the heading is one line, and its button is the way to the Pack Counter (owner call LP-2: reach the cards sooner). */
function LibraryHeading({ artwork, compact }: { artwork: string; compact: boolean }) {
  if (compact) return <header className="library-heading">
    <h1>Card Library</h1>
    <button type="button" className="button ghost" onClick={() => navigate({ page: "collection" })}>Pack Counter <span aria-hidden="true">→</span></button>
  </header>;
  return <SectionHeader eyebrow="Card Library" title="Every card. Same dojo, new paperwork." intro="Every card in the game, collected in booster series with Booster Tickets. Open one for its full dossier." art={artwork} />;
}

/** Packs are opened in one place: the Collection's Pack Counter. */
function PackCounterLink() {
  return <p className="library-pack-counter-link"><button type="button" className="button ghost" onClick={() => navigate({ page: "collection" })}>Open packs at the Pack Counter <span aria-hidden="true">→</span></button></p>;
}

export function CardLibrary({ cardId = "", view, headerArt }: { cardId?: string; view?: "binder"; headerArt: string }) {
  const binder = useBinder();
  const compact = useMediaQuery(COMPACT_MEDIA);
  return <main className="page-shell shell card-library-page">
    <ReturnToMatch />
    <LibraryHeading artwork={headerArt} compact={compact} />
    {!compact && <PackCounterLink />}
    <nav className="library-views" aria-label="Card Library views">
      <a className="button ghost" href={serializeRoute({ page: "cards" })} aria-current={view ? undefined : "page"}>All cards</a>
      <a className="button ghost" href={serializeRoute({ page: "cards", view: "binder" })} aria-current={view === "binder" ? "page" : undefined}>Dojo Binder</a>
    </nav>
    <Suspense fallback={<p className="sp-loading" aria-live="polite">Loading the cards…</p>}><LibraryCards key={view ?? "catalog"} embedded cardId={cardId || undefined} view={view} binder={binder} /></Suspense>
  </main>;
}
