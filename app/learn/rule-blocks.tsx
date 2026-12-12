// A rules passage on the page: paragraphs and bullets with glossary hovercards, tables, and one-cell tables read as
// Department Notice callouts. Every word comes from app/data/rules.json.
import type { ReactNode } from "react";
import type { RuleBlock } from "./rule-chapters";
import { highlight, inlineRuleText } from "./rules-glossary";

/** A single-cell rule table is a notice: "TITLE\nbody". */
const splitNotice = (cell: string) => {
  const [first, ...rest] = cell.split("\n");
  return rest.length && first === first.toLocaleUpperCase() ? { title: first, body: rest.join(" ") } : { title: "", body: cell };
};

function RuleNotice({ cell, mark }: { cell: string; mark: string }) {
  const { title, body } = splitNotice(cell);
  return <aside className="rule-notice">
    <span className="rule-notice-label" aria-hidden="true">Department notice</span>
    {title && <strong>{highlight(title, mark)}</strong>}
    <p>{highlight(body, mark)}</p>
  </aside>;
}

function RuleTable({ rows, mark }: { rows: (string | number)[][]; mark: string }) {
  if (!rows.length) return null;
  if (rows.length === 1 || (rows[0]?.length === 1 && rows.length <= 2)) {
    return <>{rows.flat().filter(Boolean).map((cell, index) => <RuleNotice key={index} cell={String(cell)} mark={mark} />)}</>;
  }
  const [head, ...body] = rows;
  return <div className="table-scroll"><table className="rule-table"><thead><tr>{head.map((cell, index) => <th scope="col" key={index}>{cell}</th>)}</tr></thead><tbody>{body.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td data-label={String(head[cellIndex] ?? "")} key={cellIndex}>{highlight(String(cell), mark)}</td>)}</tr>)}</tbody></table></div>;
}

/** `from` is the index of the first block shown, so a part of an intro keeps its blocks' addresses (search hits land on them). */
export function RichRuleBlocks({ blocks, scope, mark, from = 0 }: { blocks: RuleBlock[]; scope: string; mark: string; from?: number }) {
  const usedTerms = new Set<string>();
  const content: ReactNode[] = [];
  let bullets: { text: string; index: number }[] = [];
  const flush = () => {
    if (!bullets.length) return;
    content.push(<ul className="rule-bullets" key={`bullets-${bullets[0].index}`}>{bullets.map(({ text, index }) => <li key={index} data-block={`${scope}:${index}`}>{inlineRuleText(text, scope, usedTerms, mark)}</li>)}</ul>);
    bullets = [];
  };
  blocks.forEach((block, offset) => {
    const index = from + offset;
    if (block.kind === "bullet") return void bullets.push({ text: block.text, index });
    flush();
    content.push(block.kind === "table"
      ? <div key={`table-${index}`} data-block={`${scope}:${index}`}><RuleTable rows={block.rows} mark={mark} /></div>
      : <p key={`p-${index}`} data-block={`${scope}:${index}`}>{inlineRuleText(block.text, scope, usedTerms, mark)}</p>);
  });
  flush();
  return <>{content}</>;
}
