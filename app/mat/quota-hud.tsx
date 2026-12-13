// Hit Your Numbers on the mat (house rule Quota, engine/table-rules/quota.mjs): one HUD slot (app/mat/mat-slots.ts) that
// shows the seat's open quarter against its target, the quarters filed so far and the Perks held. It renders nothing
// at a table without Quota. It holds no controls: the Perk offer between quarters is an engine choice, shown on the
// mat's own choice sheet.
import type { MatSlotProps } from "./mat-slots";
import { QUOTA_RULE_ID, quotaStanding } from "../../engine/table-rules/quota.mjs";
import "./quota-hud.css";

type Standing = {
  open: { quarter: number; target: number; points: number };
  roundsLeft: number;
  filed: { quarter: number; met: boolean }[];
  perks: { id: string; scoring: { label?: string } }[];
};

const quotaOn = (game: MatSlotProps["game"]) => Boolean((game as { tableOptions?: { houseRules?: string[] } }).tableOptions?.houseRules?.includes(QUOTA_RULE_ID));
const perkName = (label: string | undefined, id: string) => (label ?? id).split(":")[0];

export default function QuotaHud({ game, seat, layout, still }: MatSlotProps) {
  if (!quotaOn(game)) return null;
  const standing = quotaStanding(game, seat) as Standing;
  const { quarter, target, points } = standing.open;
  const met = points >= target;
  const filedMet = standing.filed.filter((entry) => entry.met).length;
  const filedMissed = standing.filed.length - filedMet;
  const fill = Math.min(100, Math.round((points / target) * 100));
  const roundsLeft = `${standing.roundsLeft} round${standing.roundsLeft === 1 ? "" : "s"} left`;
  return <section className={`quota-hud quota-hud--${layout}${met ? " is-met" : ""}${still ? " is-still" : ""}`} aria-label={`Quota, quarter ${quarter}`}>
    <span className="quota-hud__badge">Q{quarter} quota</span>
    <span className="quota-hud__meter" role="meter" aria-label={`Quarter ${quarter} quota`} aria-valuemin={0} aria-valuemax={target} aria-valuenow={Math.min(points, target)} aria-valuetext={`${points} of ${target}${met ? ", met" : `, ${roundsLeft}`}`}>
      <span className="quota-hud__fill" style={{ inlineSize: `${fill}%` }} />
    </span>
    <b className="quota-hud__count">{points}/{target}</b>
    <span className="quota-hud__note">{met ? "Met" : roundsLeft}</span>
    {standing.filed.length > 0 && <span className="quota-hud__filed">Filed: {filedMet} met{filedMissed ? `, ${filedMissed} missed` : ""}</span>}
    {standing.perks.length > 0 && <ul className="quota-hud__perks" aria-label="Perks held">
      {standing.perks.map((perk) => <li key={perk.id} title={perk.scoring.label}>{perkName(perk.scoring.label, perk.id)}</li>)}
    </ul>}
  </section>;
}
