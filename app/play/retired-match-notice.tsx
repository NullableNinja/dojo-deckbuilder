// The one notice for a saved match that can't be opened, on every page that can hold one: a plain paper slip with the
// message and the actions the page offers for it (Back, Remove). A retired First Printing match (app/play/retired-match.ts)
// is the common case and has its own wrapper; a save this build can't read uses the same slip.
import { RETIRED_MATCH_MESSAGE, UNREADABLE_MATCH_MESSAGE } from "./retired-match.ts";
import "./retired-match.css";

type Action = { label: string; onClick: () => void; ariaLabel?: string };

/** Why the match can't open: a retired match, or a save this build can't read. */
export type MatchNoticeKind = "retired" | "unreadable";
const MESSAGES: Record<MatchNoticeKind, string> = { retired: RETIRED_MATCH_MESSAGE, unreadable: UNREADABLE_MATCH_MESSAGE };

type MatchNoticeProps = {
  kind: MatchNoticeKind;
  /** What the player can do about it, in order ("Back", "Remove"); none when the page holds no entry for the match. */
  actions?: Action[];
  /** Extra classes from the page that places the slip (its spacing there). */
  className?: string;
};

export function MatchNotice({ kind, actions = [], className = "" }: MatchNoticeProps) {
  return <div className={`retired-match${className ? ` ${className}` : ""}`} role="status">
    <p>{MESSAGES[kind]}</p>
    {actions.map((action) => <button key={action.label} type="button" className="button ghost retired-match-action" onClick={action.onClick} aria-label={action.ariaLabel}>{action.label}</button>)}
  </div>;
}

type Props = {
  /** The action that takes the entry out ("Take out", "Remove"), when the page holds one. */
  action?: Action;
  className?: string;
};

export function RetiredMatchNotice({ action, className }: Props) {
  return <MatchNotice kind="retired" actions={action ? [action] : []} className={className} />;
}
