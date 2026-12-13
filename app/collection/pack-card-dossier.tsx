// A card pulled in the pack opening, read in the shared Dossier (app/cards/card-inspector.tsx), the same one the Card Library
// and the hand inspector open. The card is shown as its digital face with its proof record and effect programs, and as a
// foil when it came foil.
// Loaded only when a card is read (app/collection/pack-ceremony.tsx). The Dojo Binder star saves through the storage adapter
// (app/career/personal-record.ts), under the card's collection key, as the Card Library does.
import { useEffect, useRef, useState } from "react";
import { CardFace } from "../cards/card-face";
import { CardInspector } from "../cards/card-inspector";
import { proofStatus, type ReadTarget } from "./pack-reading";
import { PERSONAL_STORAGE_KEYS, readStoredList, writeStoredList } from "../career/personal-record";
import { dossierEntry, usePrograms, type ProofCard } from "../cards/card-dossier";
import { PROGRAM_REVISION, PROGRAM_SOURCE, programEntry } from "../cards/program-entry";
import { softFailure } from "../platform/soft-failure.ts";
import "./foil.css";
import "./pack-card-dossier.css";

type PackCardDossierProps = {
  target: ReadTarget;
  /** Where the card came from, in a few words: "Pulled from Iron Wall. Pack 3 · already filed." */
  from: string;
  note: string;
  positionLabel: string;
  previousName?: string;
  nextName?: string;
  onPrevious?: () => void;
  onNext?: () => void;
  onClose: () => void;
  /** Told true once the Dossier is on screen (it then owns Escape and the focus trap), and false when it leaves. */
  onShown?: (shown: boolean) => void;
  /** The pack opening is still (reduced motion): the printed card does not flip in. */
  still: boolean;
};

/** The Second Printing's proof records, loaded once a Second Printing card is read. */
function useProofCard(target: ReadTarget) {
  const wanted = target.printing === "second-printing";
  const [proofs, setProofs] = useState<Map<string, ProofCard> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!wanted || proofs || failed) return;
    let live = true;
    import("../../content/editions/second-printing/cards.json").then((module) => {
      if (live) setProofs(new Map((module.default as unknown as { cards: ProofCard[] }).cards.map((card) => [card.catalogId, card])));
    }).catch((error: unknown) => { softFailure("pack dossier: proof cards", error); if (live) setFailed(true); });
    return () => { live = false; };
  }, [wanted, proofs, failed]);
  const proof = proofs?.get(target.catalogId) ?? null;
  return { proof, status: proofStatus({ wanted, loaded: Boolean(proofs), failed, found: Boolean(proof) }) };
}

/** The Dojo Binder star, as in the Card Library: saved on this device through the storage adapter. */
function useBinderStar(key: string) {
  const [saved, setSaved] = useState(() => readStoredList(PERSONAL_STORAGE_KEYS.binder).includes(key));
  useEffect(() => setSaved(readStoredList(PERSONAL_STORAGE_KEYS.binder).includes(key)), [key]);
  const toggle = () => {
    const ids = new Set(readStoredList(PERSONAL_STORAGE_KEYS.binder));
    if (ids.has(key)) ids.delete(key); else ids.add(key);
    writeStoredList(PERSONAL_STORAGE_KEYS.binder, ids);
    setSaved(ids.has(key));
  };
  return { saved, toggle };
}

function Provenance({ from, note, foil }: { from: string; note: string; foil: boolean }) {
  return <div className="dossier-provenance pack-dossier-provenance">
    <p><b>{from}</b> {note}</p>
    {foil && <span className="foil-badge">Foil pull</span>}
  </div>;
}

export function PackCardDossier({ target, from, note, positionLabel, previousName, nextName, onPrevious, onNext, onClose, onShown, still }: PackCardDossierProps) {
  const { proof, status } = useProofCard(target);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // A card that cannot be shown (the load failed, or it has no proof record) hands the reveal straight back.
  useEffect(() => { if (status === "unavailable") onCloseRef.current(); }, [status]);
  const shown = status === "ready";
  useEffect(() => { if (!shown) return; onShown?.(true); return () => onShown?.(false); }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  const programs = usePrograms(target.printing === "second-printing");
  const binder = useBinderStar(target.key);
  const paging = { positionLabel, previousName, nextName, previousDisabled: !onPrevious, nextDisabled: !onNext, onPrevious, onNext, onClose, reveal: !still };
  const provenance = <Provenance from={from} note={note} foil={target.foil} />;
  if (!shown || !proof) return null;

  return <CardInspector {...paging}
    card={dossierEntry(proof, null, undefined)}
    imageUrl=""
    face={<CardFace card={proof} size="lg" finish={target.foil ? "foil" : "plain"} stampKey={target.key} className="pack-dossier-face" price />}
    effectEntry={programEntry(proof.name, programs?.[proof.catalogId])}
    effectRevision={programs ? PROGRAM_REVISION : "loading…"}
    effectSource={PROGRAM_SOURCE}
    fieldData={false}
    edition="second-printing"
    saved={binder.saved} onToggleSaved={binder.toggle}
    provenance={provenance} />;
}

export default PackCardDossier;
