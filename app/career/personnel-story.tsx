// The Personnel File's Story tab: where a fighter's chapters live now that Story Mode is the only way to play them
// (owner decision 225). Read-only: the chapters won (an unwon chapter keeps its title off the page) and what the
// confidential records wait for. A fighter whose arc Story Mode deals (an arc file in content/story/packages names
// them its protagonist) gets the way in; the others' chapters return with a later arc. Wins from the retired Classic
// boards stay on file here: they live in the Living Dojo save.
import { campaignDone, type Dossier, type LivingSave } from "./living-dojo";
import { navigate } from "../shell/routing";

const ARCS = import.meta.glob<{ protagonistId?: string }>("../../content/story/packages/*/arcs/*.json", { eager: true, import: "default" });
const LEADS = new Set(Object.values(ARCS).map((arc) => arc.protagonistId).filter(Boolean));

/** Whether Story Mode deals this fighter's arc today. */
export const hasStoryArc = (fighterId: string) => LEADS.has(fighterId);

export function StoryPanel({ dossier, save }: { dossier: Dossier; save: LivingSave }) {
  const campaign = dossier.campaign;
  if (!campaign) return <p className="personnel-empty">No chapters on file.</p>;
  const playable = hasStoryArc(dossier.id);
  const won = new Set(save.campaigns[dossier.id]?.nodes ?? []);
  const done = campaignDone(save, dossier.id);
  const nodes = [...campaign.nodes].sort((a, b) => a.order - b.order);
  const wonCount = nodes.filter((node) => won.has(node.id)).length;
  const firstName = dossier.name.split(",")[0];
  const progress = done
    ? `All ${nodes.length} chapters won. ${firstName}'s confidential records are open.`
    : playable
      ? `${wonCount} of ${nodes.length} chapters won. Win all of them in Story Mode to open ${firstName}'s confidential records.`
      : `${wonCount} of ${nodes.length} chapters won. ${firstName}'s arc returns to Story Mode later; the confidential records wait for it.`;
  return <div className="personnel-story">
    <header>
      <span className="eyebrow">Story Mode</span>
      <h3 className="personnel-story-title">{campaign.title}</h3>
      {dossier.biography.campaignArc && <p>{dossier.biography.campaignArc}</p>}
      <p className="personnel-story-progress">{progress}</p>
    </header>
    <ol className="personnel-story-chapters">{nodes.map((node) => {
      const isWon = won.has(node.id);
      return <li key={node.id} className={isWon ? "is-won" : "is-open"}>
        <span className="personnel-story-number" aria-hidden="true">{isWon ? "✓" : node.order}</span>
        <span className="personnel-story-copy">
          <small>{isWon ? `Chapter ${node.order} · won · vs. ${node.opponentName}` : `Chapter ${node.order} · not yet won`}</small>
          {/* An unwon chapter keeps its title off the page, like a sealed record. */}
          <b>{isWon ? campaign.intertitles.nodes?.[node.id] ?? node.title : playable ? "Played on the Story Mode board" : "Returns with a later arc"}</b>
        </span>
      </li>;
    })}</ol>
    {playable && <div className="personnel-story-actions">
      <button type="button" className="button primary" onClick={() => navigate({ page: "campaigns", story: {} })}>
        Open Story Mode <span aria-hidden="true">→</span>
      </button>
    </div>}
  </div>;
}
