// The Office Memos builder (backlog 6): compose a house memo from Play's own table switches, its house rules and a goal
// from the scoring vocabulary; preview it as a memo card; save it on this device; apply it to a Quick Duel or a Fight a
// Friend table. The Memo of the Day is one of the presets. It adds no rule: applying a memo only sets table options
// (app/play/office-memos/memo-store.ts, engine/table-rules/memo.mjs). Opened as a FileSheet, which brings the focus trap,
// Escape and focus returned to the opener.
import { useId, useMemo, useState } from "react";
import definitionJson from "../../data/game-definition.json" with { type: "json" };
import { MEMO_LINE_MAX, MEMO_TITLE_MAX, memoGoals, presetsOn } from "../../../engine/table-rules/memo.mjs";
import { FileSheet } from "../../ui/file-sheet";
import { navigate } from "../../shell/routing";
import { QUICK_DUEL_HOUSE_RULES } from "../house-rules";
import { DEFAULT_SETTINGS } from "../play-setup-settings";
import { MemoCard } from "./memo-card";
import { applyMemoToQuickDuel, cleanMemo, fileMemoBook, memoBookRecord, newMemoId, QUICK_DUEL_ROUTE, setFriendMemo, withMemoRemoved, withMemoSaved, type HouseMemo, type MemoBook, type MemoTable } from "./memo-store";
import "./office-memos.css";

type Switch = { id: "tempo" | "locations" | "balancedMarket"; label: string };
const SWITCHES = (definitionJson as unknown as { tableOptions: { id: string; type: string; label: string }[] }).tableOptions
  .filter((option): option is Switch & { type: string } => option.type === "boolean" && option.id in DEFAULT_SETTINGS);
/** House rules a memo may choose: Play's Quick Duel rules, less assists (a memo is a table everyone plays alike). */
const MEMO_RULES = QUICK_DUEL_HOUSE_RULES.filter((rule) => !rule.assist && (!rule.editions || rule.editions.includes("second-printing")));
const GOALS = memoGoals() as { id: string; label: string }[];

/** A switch's value under a memo: the memo's, else Quick Duel's default. */
const switchValue = (table: MemoTable, id: Switch["id"]) => table[id] ?? DEFAULT_SETTINGS[id];

/** The table with one switch set: recorded only when it differs from Quick Duel's default. */
function withSwitch(table: MemoTable, id: Switch["id"], on: boolean): MemoTable {
  const next = { ...table };
  if (on === DEFAULT_SETTINGS[id]) delete next[id]; else next[id] = on;
  return next;
}

function withRule(table: MemoTable, id: string, on: boolean): MemoTable {
  const chosen = new Set(table.houseRules ?? []);
  if (on) chosen.add(id); else chosen.delete(id);
  const houseRules = MEMO_RULES.map((rule) => rule.id).filter((ruleId) => chosen.has(ruleId));
  const next = { ...table };
  if (houseRules.length) next.houseRules = houseRules; else delete next.houseRules;
  return next;
}

/** A preset as the builder edits it: cleaned like any memo, so it shows only what Play can seat. */
const editable = (memo: HouseMemo): HouseMemo => {
  const clean = cleanMemo(memo) ?? memo;
  return memo.daily ? { ...clean, daily: true } : clean;
};

type Edit = (change: Partial<HouseMemo>) => void;

/** The presets (today's Memo of the Day first) and the memos saved on this device, each one press to load. */
function MemoPicker({ presets, saved, current, onPick, onRemove }: { presets: HouseMemo[]; saved: HouseMemo[]; current: string; onPick: (memo: HouseMemo) => void; onRemove: (memo: HouseMemo) => void }) {
  const id = useId();
  return <section className="memo-builder-presets" aria-labelledby={id}>
    <h3 id={id}>Start from a memo</h3>
    <ul>{presets.map((preset) => <li key={preset.id}>
      <button type="button" className="memo-pick" aria-pressed={current === preset.id} onClick={() => onPick(preset)}>
        <b>{preset.daily ? `Memo of the Day · ${preset.title}` : preset.title}</b><small>{preset.line}</small>
      </button>
    </li>)}</ul>
    {saved.length > 0 && <>
      <h3>Saved on this device</h3>
      <ul>{saved.map((memo) => <li key={memo.id} className="memo-saved">
        <button type="button" className="memo-pick" aria-pressed={current === memo.id} onClick={() => onPick(memo)}><b>{memo.title}</b><small>{memo.line || "Your house memo."}</small></button>
        <button type="button" className="button ghost memo-remove" onClick={() => onRemove(memo)} aria-label={`Remove ${memo.title}`}>Remove</button>
      </li>)}</ul>
    </>}
  </section>;
}

/** The clauses: the memo's words, Play's table switches, its house rules and a goal from the scoring vocabulary. */
function MemoClauses({ draft, edit }: { draft: HouseMemo; edit: Edit }) {
  const id = useId();
  return <section className="memo-builder-compose" aria-labelledby={`${id}-compose`}>
    <h3 id={`${id}-compose`}>Clauses</h3>
    <label className="memo-field" htmlFor={`${id}-title`}><span>Title</span>
      <input id={`${id}-title`} value={draft.title} maxLength={MEMO_TITLE_MAX} onChange={(event) => edit({ title: event.target.value })} />
    </label>
    <label className="memo-field" htmlFor={`${id}-line`}><span>The line on the memo</span>
      <textarea id={`${id}-line`} rows={2} value={draft.line} maxLength={MEMO_LINE_MAX} onChange={(event) => edit({ line: event.target.value })} />
    </label>
    <fieldset className="memo-clauses">
      <legend>Table switches</legend>
      {SWITCHES.map((option) => <label key={option.id} className="memo-toggle">
        <input type="checkbox" checked={switchValue(draft.table, option.id)} onChange={(event) => edit({ table: withSwitch(draft.table, option.id, event.target.checked) })} />
        <span>{option.label}</span>
      </label>)}
    </fieldset>
    <fieldset className="memo-clauses">
      <legend>House rules</legend>
      {MEMO_RULES.map((rule) => <label key={rule.id} className="memo-toggle">
        <input type="checkbox" checked={draft.table.houseRules?.includes(rule.id) ?? false} onChange={(event) => edit({ table: withRule(draft.table, rule.id, event.target.checked) })} />
        <span><b>{rule.name}</b>{rule.summary && <small>{rule.summary}</small>}</span>
      </label>)}
    </fieldset>
    <label className="memo-field" htmlFor={`${id}-goal`}><span>Goal (for the record, never paid)</span>
      <select id={`${id}-goal`} value={draft.goal ?? ""} onChange={(event) => edit({ goal: event.target.value || undefined })}>
        <option value="">No goal</option>
        {GOALS.map((goal) => <option key={goal.id} value={goal.id}>{goal.label}</option>)}
      </select>
    </label>
  </section>;
}

/**
 * `tables`: which tables this career has open; the builder offers to apply a memo only to those. `initial`: the house
 * rules in use, when the player is changing them (else the builder opens on the first preset).
 */
export function MemoBuilder({ open, onClose, tables = { quickDuel: true, friends: true }, initial }: { open: boolean; onClose: () => void; tables?: { quickDuel: boolean; friends: boolean }; initial?: HouseMemo }) {
  const previewId = useId();
  const presets = useMemo(() => (presetsOn(new Date()) as HouseMemo[]).map(editable), []);
  const [book, setBook] = useState<MemoBook>(() => memoBookRecord.read());
  const [draft, setDraft] = useState<HouseMemo>(() => (initial ? editable(initial) : presets[0]));
  const [status, setStatus] = useState("");
  /** File the book; false (and nothing changes) when this browser is not keeping it. */
  const keep = (next: MemoBook) => {
    if (!fileMemoBook(next).stored) { setStatus("This browser is not keeping saved memos (storage is blocked or full), so nothing was saved."); return false; }
    setBook(next);
    return true;
  };
  const pick = (memo: HouseMemo) => { setDraft(editable(memo)); setStatus(`${memo.title} loaded. Change any clause, then save or apply it.`); };
  const edit: Edit = (change) => setDraft((current) => ({ ...current, ...change, daily: undefined }));
  const saved = book.memos.some((memo) => memo.id === draft.id);
  const isPreset = presets.some((preset) => preset.id === draft.id);
  const save = () => {
    const memo = { ...draft, id: saved ? draft.id : newMemoId(book), daily: undefined };
    if (!keep(withMemoSaved(book, memo))) return;
    setDraft(editable(memo));
    setStatus(`${draft.title} saved on this device.`);
  };
  const remove = (memo: HouseMemo) => { if (keep(withMemoRemoved(book, memo.id))) setStatus(`${memo.title} removed.`); };
  const useForQuickDuel = () => {
    if (!applyMemoToQuickDuel(draft)) { setStatus("This browser is not keeping settings, so the memo could not be filed. Set the switches on Play instead."); return; }
    onClose();
    navigate(QUICK_DUEL_ROUTE);
  };
  const useForFriends = () => { setFriendMemo(draft); onClose(); navigate({ page: "duel" }); };

  return <FileSheet open={open} onClose={onClose} eyebrow="House rules" title="Write your house rules" className="memo-builder-sheet"
    foot={<>
      {tables.quickDuel && <button type="button" className="button primary" onClick={useForQuickDuel}>Use for a Quick Duel</button>}
      {tables.friends && <button type="button" className="button" onClick={useForFriends}>Use for Fight a Friend</button>}
    </>}>
    <div className="memo-builder">
      <MemoPicker presets={presets} saved={book.memos} current={draft.id} onPick={pick} onRemove={remove} />
      <MemoClauses draft={draft} edit={edit} />
      <section className="memo-builder-preview" aria-labelledby={previewId}>
        <h3 id={previewId}>Preview</h3>
        <MemoCard memo={{ ...draft, title: draft.title.trim() || "Untitled memo" }} eyebrow={draft.daily ? "Memo of the Day" : "House memo"} />
        <button type="button" className="button" onClick={save} disabled={!draft.title.trim()}>{saved ? "Save changes" : isPreset ? "Save a copy" : "Save memo"}</button>
        <p className="memo-status" role="status" aria-live="polite">{status}</p>
      </section>
    </div>
  </FileSheet>;
}

export default MemoBuilder;
