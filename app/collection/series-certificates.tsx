// A completed series' rewards as small paper certificates, dealt one after another (shared by the pack opening's last
// beat and the page-wide celebration). Reduced motion: they are simply there.
import { GOLD_STAR_REWARD, type Reward } from "../career/career";
import { plural, rewardLabel } from "../career/career-labels";
import { foilSheetLabel, FOIL_SHEET } from "./foil-sheet-adapter";
import "./series-certificates.css";

/** One reward in a certificate's words. */
export function certificateLabel(reward: Reward) {
  if (reward.kind === FOIL_SHEET) return `${foilSheetLabel(reward.count ?? 1)}: each prints one card you own in foil`;
  if (reward.kind === GOLD_STAR_REWARD) return `${plural(reward.count ?? 1, "Gold Star")} for the Card Forge`;
  if (reward.kind === "title") return `The title ${rewardLabel(reward).replace(/^Title: /, "")}`;
  return rewardLabel(reward);
}

/** One reward in a few words, for tight spots like the Pack Counter: "Mr. Clip", "1 Gold Star", "2 Foil Sheets". */
export function shortRewardLabel(reward: Reward) {
  if (reward.kind === "unlock-character") return reward.name ?? rewardLabel(reward);
  if (reward.kind === FOIL_SHEET) return foilSheetLabel(reward.count ?? 1);
  if (reward.kind === GOLD_STAR_REWARD) return plural(reward.count ?? 1, "Gold Star");
  if (reward.kind === "title") return rewardLabel(reward).replace(/^Title: /, "");
  return rewardLabel(reward);
}

/** "Iron Wall is complete. Rewards: …", for the live region. */
export const completionAnnouncement = (seriesName: string, rewards: Reward[]) => `${seriesName} is complete. Rewards: ${rewards.map(certificateLabel).join("; ")}.`;

export function SeriesCertificates({ seriesName, rewards }: { seriesName: string; rewards: Reward[] }) {
  return <div className="series-certificates">
    <span className="series-certificates-stamp">Series complete</span>
    <h3>{seriesName}</h3>
    {rewards.length > 0 && <ul aria-label={`${seriesName} rewards`}>
      {rewards.map((reward, index) => <li key={`${reward.kind}-${index}`} style={{ ["--i" as string]: index }} className={`series-certificate is-${reward.kind}`}>{certificateLabel(reward)}</li>)}
    </ul>}
  </div>;
}
