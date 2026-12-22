// The verdict under a chapter bout of the retired Classic boards (Story Mode v1, event kind "story") that was still on
// the mat when they retired: a win files the chapter in the Living Dojo once (app/career/campaign-rewards.ts, which pays the
// first-completion foil), so no chapter completion is lost. The result screen's own button leads back to Story Mode.
import { useEffect, useState } from "react";
import { fileCampaignWin } from "../career/campaign-rewards";
import { useDossier } from "../career/living-dojo-load";
import "../today/quarterly-verdict.css"; // the `.qr-verdict` box

const filed = new WeakSet<object>();

export function ClassicChapterVerdict({ game, eventId, won }: { game: object; eventId: string; won: boolean }) {
  const [fighterId, nodeId] = eventId.split("/");
  const dossier = useDossier(fighterId);
  const [done, setDone] = useState(false);
  const node = dossier?.campaign?.nodes.find((entry) => entry.id === nodeId) ?? null;
  useEffect(() => {
    if (!won || !dossier?.campaign || !node || filed.has(game)) return;
    filed.add(game);
    fileCampaignWin(fighterId, node.id, dossier.campaign.nodes);
    setDone(true);
  }, [dossier, node]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!dossier?.campaign || !node) return null;
  // The verdict box the exam and the review report use (app/today/quarterly-verdict.css .qr-verdict).
  return <section className="qr-verdict" aria-label="Story Mode chapter">
    <span className="eyebrow">{dossier.name} · {dossier.campaign.title}</span>
    <p role="status">{won ? <><b>Chapter won.</b> {node.title}{done ? " is filed in their Personnel File." : " is on file."}</> : <><b>Not won.</b> {node.title} stays open.</>}</p>
  </section>;
}
