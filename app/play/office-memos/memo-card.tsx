// The memo card: one house memo as a paper notice (title, line, the clauses it sets and its goal). The builder's live
// preview, the friendly desk's "house memo" notice and an invite's memo all draw this one card.
import type { ReactNode } from "react";
import definitionJson from "../../data/game-definition.json" with { type: "json" };
import { memoGoal } from "../../../engine/table-rules/memo.mjs";
import { HOUSE_RULES } from "../house-rules";
import type { HouseMemo } from "./memo-store";
import "./office-memos.css";

type SwitchDeclaration = { id: string; type: string; label: string; default?: boolean };
const SWITCHES = (definitionJson as unknown as { tableOptions: SwitchDeclaration[] }).tableOptions.filter((option) => option.type === "boolean");

/** The memo's clauses as short lines: each switch it changes, each house rule it adds. */
export function memoClauseLines(memo: HouseMemo) {
  const lines: string[] = [];
  for (const option of SWITCHES) {
    const value = memo.table[option.id as keyof HouseMemo["table"]];
    if (typeof value === "boolean") lines.push(`${option.label}: ${value ? "on" : "off"}`);
  }
  for (const id of memo.table.houseRules ?? []) {
    const rule = HOUSE_RULES.find((entry) => entry.id === id);
    if (rule) lines.push(`${rule.name}${rule.summary ? ` — ${rule.summary}` : ""}`);
  }
  return lines;
}

/** The goal's words, or "" without one. */
export const memoGoalLabel = (memo: HouseMemo) => (memoGoal(memo) as { label?: string } | null)?.label ?? "";

export function MemoCard({ memo, eyebrow = "House memo", action, className = "", headingLevel = 3 }: { memo: HouseMemo; eyebrow?: string; action?: ReactNode; className?: string; headingLevel?: 2 | 3 }) {
  const lines = memoClauseLines(memo);
  const goal = memoGoalLabel(memo);
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return <article className={`memo-card${className ? ` ${className}` : ""}`} aria-label={`${eyebrow}: ${memo.title}`}>
    <span className="eyebrow">{eyebrow}</span>
    <Heading className="memo-card-title">{memo.title}</Heading>
    {memo.line && <p className="memo-card-line">{memo.line}</p>}
    <ul className="memo-card-clauses">
      {lines.length ? lines.map((line) => <li key={line}>{line}</li>) : <li>The standard table: nothing changed.</li>}
    </ul>
    {goal && <p className="memo-card-goal"><b>Goal</b> {goal}. <small>For the record only: it never pays.</small></p>}
    {action && <div className="memo-card-actions">{action}</div>}
  </article>;
}
