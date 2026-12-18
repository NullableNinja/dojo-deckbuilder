// The Personnel File's Personnel Track (docs/design/gold-stars-fighter-track.md): the fighter's track, filed right here
// with the Gold Stars the career holds, and a status line that says what changed (spending Gold Stars is never silent).
import { useState } from "react";
import { stampWallet, type WorkshopResult } from "../forge/workshop";
import { commitWorkshop, useWorkshop } from "../forge/workshop-store";
import { goldNotice, type GoldNotice } from "../forge/forge-gold-notice";
import { FighterTrack } from "./fighter-track-panel";
import { useCareer } from "./use-career";
import type { Seal } from "./personnel";

export function PersonnelTrack({ fighter, seals }: { fighter: { catalogId: string; name: string }; seals: Seal[] }) {
  const workshop = useWorkshop();
  const wallet = stampWallet(workshop, useCareer().state);
  const [notice, setNotice] = useState<GoldNotice | null>(null);
  const earned = new Set(seals.filter((seal) => seal.earned).map((seal) => seal.id));
  const own = wallet.earmarked[fighter.catalogId] ?? 0;
  const keep = (result: WorkshopResult, message: string) => setNotice(goldNotice(result, message, !result.error && commitWorkshop(result.workshop).ok));
  return <div className="personnel-track">
    <h3>Gold Star upgrades <small className="personnel-track__wallet"><span aria-hidden="true">★ </span>{wallet.balance} Gold {wallet.balance === 1 ? "Star" : "Stars"} to spend{own ? ` · ${own} more for ${fighter.name}` : ""}</small></h3>
    <p className="personnel-track__notice" role="status" data-kind={notice?.kind}>{notice ? `${notice.title}: ${notice.message}` : ""}</p>
    <FighterTrack fighter={fighter} workshop={workshop} wallet={wallet} seals={earned} onChange={keep} />
  </div>;
}
