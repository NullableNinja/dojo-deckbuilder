// A Tag Team / Boss Blitz team in full: every fighter's name, HP and state, and the Tag in buttons. On a tablet and on
// desktop the mat's team rail shows portraits and HP only and opens this sheet (long-pages decision 7, docs/cleanup/plan.md §2.1);
// stacking the fighters covered the mat, and a wider rail takes width from it.
import type { EngineAction, EngineSeat } from "./engine-session.ts";
import { artistUrl, fighterIllustrationUrl } from "../cards/card-art";
import cardPlaceholderUrl from "../assets/art/card-placeholder-v2.webp";
import { FileSheet } from "../ui/file-sheet";
import type { MatCard } from "./mat-parts";

/** One roster row as the rail and the sheet show it. */
export type TeamMember = { index: number; card: MatCard; active: boolean; knockedOut: boolean; hp: number; maxHp: number; percent: number; tag: EngineAction | null };

/** The seat's roster, read once for the rail and the sheet: the active fighter's HP is the seat's own. */
export function teamMembers(seat: EngineSeat, tags: EngineAction[]): TeamMember[] {
  return (seat.roster ?? []).map((entry, index) => {
    const active = index === seat.activeIndex;
    const hp = active ? seat.hp : entry.hp ?? 0;
    const maxHp = active ? seat.maxHp : entry.maxHp ?? seat.maxHp;
    return {
      index, card: entry.character as MatCard, active, knockedOut: Boolean(entry.knockedOut), hp, maxHp,
      percent: Math.max(0, Math.min(100, Math.round(hp / Math.max(1, maxHp) * 100))),
      tag: tags.find((action) => action.fighterIndex === index) ?? null,
    };
  });
}

export const memberState = (member: TeamMember) => member.knockedOut ? "K.O." : member.active ? "On the mat" : `${member.hp}/${member.maxHp} HP`;

export const portraitUrl = (card: MatCard) => fighterIllustrationUrl(card) ?? artistUrl(card) ?? cardPlaceholderUrl;

export function TeamSheet({ open, owner, members, onTag, onClose }: { open: boolean; owner: string; members: TeamMember[]; onTag?: (action: EngineAction) => void; onClose: () => void }) {
  const standing = members.filter((member) => !member.knockedOut).length;
  return <FileSheet open={open} onClose={onClose} eyebrow={`${standing} / ${members.length} standing`} title={owner} className="team-sheet">
    <ol className="team-sheet-list">{members.map((member) => <li key={`${member.card.catalogId}-${member.index}`} className={`team-sheet-row${member.active ? " is-active" : ""}${member.knockedOut ? " is-ko" : ""}`}>
      <span className="team-sheet-portrait" aria-hidden="true"><img src={portraitUrl(member.card)} alt="" /></span>
      <span className="team-sheet-copy">
        <b>{member.card.name}</b>
        <span className="team-sheet-hp" role="meter" aria-label={`${member.card.name} HP`} aria-valuemin={0} aria-valuemax={member.maxHp} aria-valuenow={member.hp}><i style={{ width: `${member.percent}%` }} /></span>
        <small>{memberState(member)}</small>
      </span>
      {member.tag && onTag && <button type="button" className="team-sheet-tag" onClick={() => { onClose(); onTag(member.tag!); }}>Tag in</button>}
    </li>)}</ol>
  </FileSheet>;
}
