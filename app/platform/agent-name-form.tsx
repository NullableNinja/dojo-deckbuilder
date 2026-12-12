// The player's screen name: file your own, or roll a new Paper-Fu name (docs/accounts-plan.md, "Agent names").
// Used in the Field Agent menu and on Settings, "You". Names are React text, never HTML.
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { discriminatorFor, formatDiscriminator } from "./agent-name.ts";
import { handleOf, type AgentIdentity } from "./agent-identity.ts";
import { SCREEN_NAME_MAX, SCREEN_NAME_RULE, normalizeScreenName, type ScreenNameCheck } from "./screen-name.ts";
import "./agent-name-form.css";

/** "Laminated Tiger #4821", with the number set smaller. */
export function AgentHandle({ agent }: { agent: AgentIdentity }) {
  return <span className="agent-handle"><span className="agent-handle-name">{agent.displayName}</span> <span className="agent-handle-number">#{formatDiscriminator(discriminatorFor(agent.agentSeed))}</span></span>;
}

type AgentNameFormProps = {
  agent: AgentIdentity;
  /** File a typed name; the check says whether it was taken and why not. */
  onRename: (typed: string) => ScreenNameCheck;
  /** Deal a new generated name and number. */
  onRoll: () => AgentIdentity;
  compact?: boolean;
};

export function AgentNameForm({ agent, onRename, onRoll, compact = false }: AgentNameFormProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState(agent.displayName);
  const [problem, setProblem] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  // A name filed or rolled elsewhere (the menu and Settings share it) shows here too.
  useEffect(() => { setDraft(agent.displayName); }, [agent.displayName]);

  const file = (event: FormEvent) => {
    event.preventDefault();
    if (normalizeScreenName(draft) === agent.displayName) { setProblem(null); setStatus("That is already your name."); return; }
    const check = onRename(draft);
    if (!check.ok) { setProblem(check.message); setStatus(""); input.current?.focus(); return; }
    setProblem(null);
    setStatus(`Filed. You are ${check.name} now.`);
  };
  const roll = () => {
    const next = onRoll();
    setProblem(null);
    setStatus(`New name dealt: ${handleOf(next)}.`);
  };

  const ruleId = `${id}-rule`, problemId = `${id}-problem`;
  return <form className={`agent-name-form${compact ? " agent-name-form--compact" : ""}`} onSubmit={file} noValidate>
    <label htmlFor={`${id}-name`}>Screen name</label>
    <div className="agent-name-row">
      <input ref={input} id={`${id}-name`} value={draft} maxLength={SCREEN_NAME_MAX} autoComplete="nickname" autoCapitalize="words" spellCheck={false} enterKeyHint="done" aria-invalid={problem ? true : undefined} aria-describedby={problem ? `${problemId} ${ruleId}` : ruleId} onChange={(event) => { setDraft(event.target.value); setProblem(null); setStatus(""); }} />
      <button type="submit" className="button primary">File it</button>
    </div>
    {problem && <p id={problemId} className="agent-name-problem" role="alert">{problem}</p>}
    <p id={ruleId} className="agent-name-rule">{SCREEN_NAME_RULE}. Your number stays with your name.</p>
    <div className="agent-name-actions">
      <button type="button" className="button ghost" onClick={roll}>Roll a new name</button>
      <span className="agent-name-status" role="status">{status}</span>
    </div>
  </form>;
}
