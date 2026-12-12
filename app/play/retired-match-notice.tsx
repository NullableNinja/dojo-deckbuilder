// The one notice for a retired First Printing match (app/play/retired-match.ts), on every page that can hold one: a plain
// paper slip with the message and, where the page keeps an entry for the match, the action that takes it out.
import { RETIRED_MATCH_MESSAGE } from "./retired-match.ts";
import "./retired-match.css";

type Props = {
  /** The action that takes the entry out ("Take out", "Remove"), when the page holds one. */
  action?: { label: string; onClick: () => void; ariaLabel?: string };
  /** Extra classes from the page that places the slip (its spacing there). */
  className?: string;
};

export function RetiredMatchNotice({ action, className = "" }: Props) {
  return <div className={`retired-match${className ? ` ${className}` : ""}`} role="status">
    <p>{RETIRED_MATCH_MESSAGE}</p>
    {action && <button type="button" className="button ghost retired-match-action" onClick={action.onClick} aria-label={action.ariaLabel}>{action.label}</button>}
  </div>;
}
