// Kata Problems, The Fundamentals' practice shelf (#fundamentals/practice; older #kata addresses still land here): one set of puzzles. The set
// is a folder with a tab per Form (docs/design/pages/pages-plan.md, M8): the next problem to solve first, then the Form's
// problems as short rows; a sealed Form is one card that says what opens it. The last tab is the reward ladder, which
// counts every solve and pays card backs, a mat frame and titles from the Wardrobe. Each problem is a
// position on the real engine with one goal, a difficulty and a stamp once solved on this device (CLEAN for a
// first-try solve without the hint). "Your redos" lists the moments taken over again from finished matches (Redo the
// Meeting, app/result/redo.ts): practice, paying nothing.
import { useEffect, useRef, useState } from "react";
import { formNumeral, formOpen, kataSet, type KataForm, type KataSet } from "./kata-catalog.ts";
import { readKataProgress, tallyFor, tallyKata, type KataProgress } from "./kata-progress.ts";
import { KATA_REWARDS, SLOT_NAME, isUnlocked, requirementLabel } from "../collection/cosmetics";
import { CosmeticSwatch } from "../collection/wardrobe";
import { PfScreen } from "../ui/pf-screen";
import { launchKata } from "./kata-launch.ts";
import { navigate, replaceRoute } from "../shell/routing";
import { defaultMatchEdition } from "../play/edition-policy.ts";
import type { Edition } from "../play/editions.ts";
import { PageTabs, usePageTab, type PageTab } from "../ui/page-tabs";
import "./kata.css";
import { HeroIntro } from "../home/hero-intro";
import { readRedos, removeRedo, type RedoEntry } from "../result/redo.ts";
import { launchRedoSave } from "../result/redo-launch.ts";
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import "../result/redo.css";

const stars = (count: number) => "★".repeat(count) + "☆".repeat(3 - count);


const solvedIn = (progress: KataProgress) => (id: string) => Boolean(progress[id]?.solvedAt);
const setTally = (set: KataSet, progress: KataProgress) => tallyFor(progress, set.problems.map((problem) => problem.id));

function RewardLadder({ progress }: { progress: KataProgress }) {
  const tally = tallyKata(progress);
  const next = KATA_REWARDS.find(({ item }) => !isUnlocked(item, 0, tally));
  return <section className="kata-ladder" aria-labelledby="kata-ladder-title">
    <header><span className="eyebrow">Unlockables</span><h2 id="kata-ladder-title">The reward ladder</h2><p>{next ? <>Next: <b>{next.item.name}</b> ({SLOT_NAME[next.slot].toLowerCase()}), {requirementLabel(next.item).replace(/^S/, "s")}.</> : "Every Kata reward is yours."} Wear what you earn from the Wardrobe.</p><p>Clean rewards count first-try solves without a hint. Other rewards count every solve.</p></header>
    <ol>{KATA_REWARDS.map(({ slot, item }) => {
      const earned = isUnlocked(item, 0, tally);
      const need = item.kata ?? item.clean ?? 0;
      const have = item.kata !== undefined ? tally.solved : tally.clean;
      return <li key={item.id} className={earned ? "is-earned" : ""}>
        <CosmeticSwatch slot={slot} item={item} />
        <span className="kata-ladder-copy"><small>{SLOT_NAME[slot]}</small><b>{item.name}</b><span>{earned ? "Earned" : `${requirementLabel(item)} · ${Math.min(have, need)}/${need}`}</span></span>
        <i role="meter" aria-label={`${item.name}: ${item.kata !== undefined ? "problems solved" : "clean solves"}`} aria-valuemin={0} aria-valuemax={need} aria-valuenow={Math.min(have, need)}><em style={{ width: `${Math.min(1, have / need) * 100}%` }} /></i>
      </li>;
    })}</ol>
    <button type="button" className="button ghost kata-ladder-go" onClick={() => navigate({ page: "collection", tab: "wardrobe" })}>Open the Wardrobe <span aria-hidden="true">→</span></button>
  </section>;
}

/** One Form, as one folder tab: the next problem to solve first, then the Form's problems as short rows. */
function FormPanel({ set, form, progress, onBack, routeProblem }: { set: KataSet; form: KataForm; progress: KataProgress; onBack: (form: number) => void; routeProblem?: string }) {
  const solved = solvedIn(progress);
  const open = formOpen(set, form, solved);
  const done = form.problems.filter((problem) => solved(problem.id)).length;
  const previous = set.forms.find((entry) => entry.number === form.number - 1);
  const titleId = `kata-${set.edition}-form-${form.number}`;
  const returned = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!routeProblem) return;
    const frame = window.requestAnimationFrame(() => returned.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [routeProblem]);
  // A sealed Form is one card: what opens it and how far along that is. Its problems are not listed.
  if (!open && previous) {
    const need = Math.min(set.opensAfter, previous.problems.length);
    const have = Math.min(need, previous.problems.filter((problem) => solved(problem.id)).length);
    return <section className="kata-form kata-form--sealed" aria-labelledby={titleId}>
      <span className="kata-sealed-stamp" aria-hidden="true">Sealed</span>
      <header><span className="kata-form-number">Form {formNumeral(form.number)}</span><h2 id={titleId}>{form.title}</h2></header>
      <p>{form.problems.length} problems, sealed until you solve {need} in Form {formNumeral(previous.number)}: {previous.title}.</p>
      <div className="kata-sealed-meter"><i role="meter" aria-label={`Solves toward Form ${formNumeral(form.number)}`} aria-valuemin={0} aria-valuemax={need} aria-valuenow={have}><em style={{ width: `${(have / need) * 100}%` }} /></i><b>{have} of {need} solved</b></div>
      <button type="button" className="button ghost" onClick={() => onBack(previous.number)}>Back to Form {formNumeral(previous.number)} <span aria-hidden="true">→</span></button>
    </section>;
  }
  const next = form.problems.find((problem) => !solved(problem.id)) ?? null;
  return <section className="kata-form" aria-labelledby={titleId}>
    <header><span className="kata-form-number">Form {formNumeral(form.number)}</span><div><h2 id={titleId}>{form.title}</h2><p>{form.blurb}</p></div><span className="kata-form-count">{done}/{form.problems.length}</span></header>
    {next && <article className="kata-next" aria-labelledby={`${titleId}-next`}>
      <span className="eyebrow">Up next · No. {next.number}</span>
      <h3 id={`${titleId}-next`}>{next.title}</h3>
      <p>{next.brief}</p>
      <div className="kata-next-foot"><span role="img" aria-label={`Difficulty ${next.difficulty} of 3`}>{stars(next.difficulty)}</span><button ref={next.id === routeProblem ? returned : undefined} type="button" className="button primary" onClick={() => launchKata(next)}>Solve it <span aria-hidden="true">→</span></button></div>
    </article>}
    <ol className="kata-list kata-list--rows" aria-label={next ? "Other problems in this form" : "Problems in this form"}>{form.problems.filter((problem) => problem !== next).map((problem) => {
      const entry = progress[problem.id];
      const clean = entry?.clean ?? entry?.attempts === 1;
      return <li key={problem.id}><button ref={problem.id === routeProblem ? returned : undefined} type="button" onClick={() => launchKata(problem)} className={entry?.solvedAt ? "is-solved" : undefined} aria-label={`No. ${problem.number}, ${problem.title}: ${entry?.solvedAt ? (clean ? "solved clean" : "solved") : "open"}, difficulty ${problem.difficulty} of 3`}>
        <span className={`kata-list-glyph${entry?.solvedAt ? (clean ? " is-clean" : " is-solved") : ""}`} aria-hidden="true">{problem.number}</span>
        <b aria-hidden="true">{problem.title}</b>
        <span className="kata-list-meta" aria-hidden="true">{stars(problem.difficulty)}{entry?.attempts ? ` · ${entry.attempts} ${entry.attempts === 1 ? "attempt" : "attempts"}` : ""}</span>
        {entry?.solvedAt && <span className={`kata-list-stamp${clean ? " is-clean" : ""}`} aria-hidden="true">{clean ? "CLEAN" : "SOLVED"}</span>}
      </button></li>;
    })}</ol>
  </section>;
}

/** Your redos: each moment taken over again, its latest try, and "Try again" (the same cut, practice). */
function RedoShelf() {
  const [redos, setRedos] = useState<RedoEntry[]>(() => readRedos());
  const name = (id: string | undefined) => (id && FIGHTER_CARDS.find((card) => card.catalogId === id)?.name.split(",")[0]) || "A fighter";
  const drop = (id: string) => { removeRedo(id); setRedos(readRedos()); };
  return <section className="redo-shelf" aria-labelledby="kata-redos-title">
    <header><span className="eyebrow">Redo the Meeting · practice</span><h2 id="kata-redos-title">Your redos</h2><p>Moments you took over again from a finished match: from the result, Sensei's Review or Instant Replay. Redos pay nothing and never change a record, stamp or run.</p></header>
    {redos.length ? <ol>{redos.map((entry) => {
      const you = name(entry.fighters[entry.seat]);
      const them = entry.fighters.filter((_, seat) => seat !== entry.seat).map(name).join(", ");
      return <li key={entry.id} className="redo-row">
        <span className="redo-row-copy"><b>{you} vs {them}</b><small>{entry.from} · round {entry.round}, move {entry.at} · {entry.tries} {entry.tries === 1 ? "try" : "tries"}</small></span>
        {entry.last && <span className={`redo-mark${entry.last.won ? " is-won" : ""}`}>{entry.last.won ? "Won it" : "Lost it"}</span>}
        <span className="redo-row-actions">
          <button type="button" className="button primary" onClick={() => launchRedoSave(entry.save, entry.round)} aria-label={`Try again: ${you} vs ${them}, round ${entry.round}`}>Try again <span aria-hidden="true">→</span></button>
          <button type="button" className="button ghost" onClick={() => drop(entry.id)} aria-label={`Remove the redo ${you} vs ${them}, round ${entry.round}`}>Remove</button>
        </span>
      </li>;
    })}</ol> : <p className="redo-note">No redos yet. After a match, open "Redo a moment" on the result to take over from any turn.</p>}
  </section>;
}

type FolderTab = `form-${number}` | "rewards" | "redos";

/** One printing's set as a folder: a tab per Form, then the reward ladder. Opens on the first Form with work left. */
function SetFolder({ set, progress, routeTab, routeProblem }: { set: KataSet; progress: KataProgress; routeTab?: string; routeProblem?: string }) {
  const solved = solvedIn(progress);
  const tally = tallyKata(progress);
  const next = KATA_REWARDS.find(({ item }) => !isUnlocked(item, 0, tally));
  const tabs: PageTab<FolderTab>[] = [
    ...set.forms.map((form) => {
      const open = formOpen(set, form, solved);
      const done = form.problems.filter((problem) => solved(problem.id)).length;
      return { id: `form-${form.number}` as const, label: `Form ${formNumeral(form.number)}`, hint: open ? `${done} of ${form.problems.length} solved` : "Sealed" };
    }),
    { id: "rewards", label: "Rewards", hint: next ? "Next unlock" : "All earned" },
    { id: "redos", label: "Your redos", hint: "Practice" },
  ];
  const firstWithWork = set.forms.find((form) => formOpen(set, form, solved) && form.problems.some((problem) => !solved(problem.id))) ?? set.forms[0];
  const [tab, setTab] = usePageTab<FolderTab>(tabs, undefined, tabs.find((entry) => entry.id === routeTab)?.id ?? `form-${firstWithWork.number}`);
  const address = (next: FolderTab) => ({ page: "kata" as const, edition: set.edition, tab: next });
  const form = set.forms.find((entry) => `form-${entry.number}` === tab);
  return <PageTabs id={`kata-${set.edition}`} label="Kata Problems" tabs={tabs} value={tab} onChange={setTab} route={address} sticky className="kata-folder">
    {form ? <FormPanel set={set} form={form} progress={progress} routeProblem={routeProblem} onBack={(number) => { setTab(`form-${number}`); replaceRoute(address(`form-${number}`)); }} /> : tab === "redos" ? <RedoShelf /> : <RewardLadder progress={progress} />}
  </PageTabs>;
}

/** `edition` is the set the address names (older #kata/<printing> links); without one, the set new matches deal. */
export default function KataPage({ edition, routeTab, routeProblem }: { edition?: Edition; routeTab?: string; routeProblem?: string }) {
  const [progress] = useState(readKataProgress);
  const shown = kataSet(edition ?? defaultMatchEdition());
  const retiredSet = edition && edition !== shown.edition;
  const tally = setTally(shown, progress);
  // The tally says what the next solves earn (W2-22): the first reward on the ladder not yet unlocked.
  const nextUnlock = KATA_REWARDS.find(({ item }) => !isUnlocked(item, 0, tallyKata(progress)));
  return <main className="page-shell shell kata-page" aria-labelledby="kata-title"><PfScreen key={shown.edition}>
    <header className="page-hero"><div><span className="eyebrow">Practice forms</span><h1 id="kata-title">Kata Problems</h1><HeroIntro>Short puzzles on the real engine. Each one drops you into the middle of a fight at the start of your Yell with one goal: the knockout, this turn. The defender's HP is exactly the most damage the position can deal, so only the best order wins. Solve on your first try without the hint for a clean stamp.</HeroIntro></div><div className="page-hero-tally"><b>{tally.solved}</b><span>of {shown.problems.length} solved · {tally.clean} clean</span>{nextUnlock && <span className="kata-tally-next">Next unlock: <b>{nextUnlock.item.name}</b></span>}</div></header>

    {retiredSet && <p className="kata-printing-note">First Printing exercises have retired. These are the Second Printing puzzles. Earlier solves still count toward rewards.</p>}
    <SetFolder key={shown.edition} set={shown} progress={progress} routeTab={routeTab} routeProblem={routeProblem} />
  </PfScreen></main>;
}
