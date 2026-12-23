// The Field Agent badge at the top right: photo, Clearance Level and where the file lives, in words. It opens the
// Field Agent ID card (the user menu); its name starts with the words it shows, then says the level and save state,
// and an ember dot on the photo (said in the name too) means What's new has an entry this save hasn't opened.
import { AgentAvatar } from "./agent-avatar";
import { forwardRef } from "react";
import { badgeAccount, badgeLabel, badgeSentence, badgeWord } from "./agent-badge";
import { cloudEnabled, framedPage } from "./cloud-config";
import { useCloudStatus } from "./cloud-runtime";
import { useWhatsNewUnseen } from "./use-whats-new-dot.ts";
import "../ui/task-dot.css";

/** `ticketsWaiting`: Booster Tickets not yet opened, said in the badge's label; the count shows on the CARDS tab (W1-26). */
type Props = { name: string; avatarSrc: string; pictureSrc?: string | null; level: number | null; ticketsWaiting?: number; open: boolean; controls: string; onToggle: () => void };

export const AgentBadge = forwardRef<HTMLButtonElement, Props>(function AgentBadge({ name, avatarSrc, pictureSrc = null, level, ticketsWaiting = 0, open, controls, onToggle }, ref) {
  const cloud = useCloudStatus();
  const account = badgeAccount({ configured: cloudEnabled, framed: cloudEnabled && framedPage(), state: cloud.state });
  const word = account === "out" ? "Guest" : badgeWord(account, cloud.state);
  // What's new has an entry this save hasn't opened: a dot on the photo, in words in the name (decision WN-6).
  const news = useWhatsNewUnseen();
  const label = badgeLabel({ name, level, word, sentence: badgeSentence(account, cloud.state), ticketsWaiting, news });
  return <button ref={ref} type="button" className="agent-badge" data-account={account} onClick={onToggle} aria-haspopup="dialog" aria-expanded={open} aria-controls={controls} aria-label={label}>
    <span className="agent-badge-photo"><AgentAvatar fallback={avatarSrc} picture={pictureSrc} />{news && <span className="task-dot agent-badge-news" aria-hidden="true"><span className="task-dot-mark" /></span>}</span>
    <span className="agent-badge-text"><span className="agent-badge-name">{name}</span>{" "}{level !== null && <><b>CL {level}</b>{" "}</>}<small>{word}</small></span>
  </button>;
});
