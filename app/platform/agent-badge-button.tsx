// The Field Agent badge at the top right: photo, Clearance Level and where the file lives, in words. It opens the
// Field Agent ID card (the user menu); its name says the level and the save state so a screen reader hears both.
import { AgentAvatar } from "./agent-avatar";
import { forwardRef } from "react";
import { badgeAccount, badgeSentence, badgeWord } from "./agent-badge";
import { cloudEnabled, framedPage } from "./cloud-config";
import { useCloudStatus } from "./cloud-runtime";

/** `ticketsWaiting`: Booster Tickets not yet opened, shown as a dot on the photo (the ID card says how many). */
type Props = { name: string; avatarSrc: string; pictureSrc?: string | null; level: number | null; ticketsWaiting?: number; open: boolean; controls: string; onToggle: () => void };

export const AgentBadge = forwardRef<HTMLButtonElement, Props>(function AgentBadge({ name, avatarSrc, pictureSrc = null, level, ticketsWaiting = 0, open, controls, onToggle }, ref) {
  const cloud = useCloudStatus();
  const account = badgeAccount({ configured: cloudEnabled, framed: cloudEnabled && framedPage(), state: cloud.state });
  const word = account === "out" ? "Guest" : badgeWord(account, cloud.state);
  const waiting = ticketsWaiting > 0 ? ` ${ticketsWaiting} Booster ${ticketsWaiting === 1 ? "Ticket" : "Tickets"} waiting.` : "";
  const label = `Your Field Agent ID card. ${name}${level !== null ? `, Clearance Level ${level}` : ""}. ${badgeSentence(account, cloud.state)}.${waiting}`;
  return <button ref={ref} type="button" className="agent-badge" data-account={account} onClick={onToggle} aria-haspopup="dialog" aria-expanded={open} aria-controls={controls} aria-label={label}>
    <span className="agent-badge-photo"><AgentAvatar fallback={avatarSrc} picture={pictureSrc} />{ticketsWaiting > 0 && <i className="agent-badge-dot" aria-hidden="true" />}</span>
    <span className="agent-badge-text"><span className="agent-badge-name">{name}</span>{level !== null && <b>L{level}</b>}<small>{word}</small></span>
  </button>;
});
