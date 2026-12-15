// The Department Bulletin on Home: a cork board with this week's notices pinned to it. The Incident launches
// a match with that week's table; the other notices lead to the Office Pool, the Department Rivalry season meter, a
// puzzle, a fighter's file and a grievance on file.
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import { fighterIllustrationUrl } from "../mat/fighter-art";
import { bulletinFor } from "./bulletin.ts";
import { dayLabel, utcDay } from "../today/daily-bout.ts";
import { KATA_POOL } from "../learn/kata-catalog.ts";
import { allRivalries } from "../mat/fighter-voices.ts";
import { launchKata } from "../learn/kata-launch.ts";
import { OFFERS_AUTO } from "../play/launch-queue.ts";
import { launch } from "../play/launch.ts";
import { withMatchTable } from "../result/match-tables";
import { navigate } from "../shell/routing";
import { useModeAccess } from "../play/mode-gate";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { markBulletinRead, pinnedBulletins } from "../story/world-state.ts";
import { Term } from "../ui/term";
import { paperScrollBehavior } from "../ui/paper-toast-context";
import { OfficePoolNotice } from "./office-pool-notice";
import { RivalryNotice } from "./rivalry-notice";

const OfficePoolSheet = lazy(() => import("./office-pool-sheet"));

type Fighter = { catalogId: string; name: string; cardType: string; flavorText?: string | null };
const FIGHTERS: Fighter[] = FIGHTER_CARDS.filter((card) => fighterIllustrationUrl(card));
/** The Office Pool draws its field from the fighters the reel can draw. */
const POOL_ROSTER = FIGHTERS.map((card) => card.catalogId);
const byId = new Map(FIGHTERS.map((card) => [card.catalogId, card]));
// The featured Kata Problem comes from every printing's set (the catalog, not the solver: Home does not load the
// engine). Each problem carries its printing, so it is dealt on its own cards.

/** This week's board (the same for every agent). */
function thisWeek() {
  const rivalries = allRivalries();
  return { rivalries, board: bulletinFor(utcDay(), { fighters: FIGHTERS.length, problems: KATA_POOL.length, rivalries: rivalries.length }) };
}

/** The Bulletin's folder-tab note on a phone's Home: a pinned World Change first, else the week it covers. */
export function bulletinHint() {
  const pinned = pinnedBulletins().length;
  return pinned ? `${pinned} pinned ${pinned === 1 ? "notice" : "notices"}` : `Week of ${dayLabel(thisWeek().board.startDay)}`;
}

/**
 * `inFolder`: inside Home's lower folder on a phone (app/home/home-folder.tsx), where the folder tab names it, so the board
 * drops its own heading and its sideways cork strip keeps swipes from turning the folder.
 */
export function BulletinBoard({ inFolder = false, focusIncident = false }: { inFolder?: boolean; focusIncident?: boolean }) {
  const { rivalries, board } = thisWeek();
  const you = FIGHTERS[board.fighterIndex];
  const them = FIGHTERS[board.opponentIndex];
  const featured = FIGHTERS[(board.fighterIndex + board.problemIndex + 7) % FIGHTERS.length];
  // A notice that leads into a mode the player has not opened yet is left off the board (app/mode-reveal.tsx).
  const access = useModeAccess();
  const problem = access.forMode("kata")?.open === false ? undefined : KATA_POOL[board.problemIndex];
  const filesOpen = access.forMode("personnel")?.open !== false;
  const rivalry = rivalries[board.rivalryIndex];
  // A Story Mode World Change pins its Bulletin here until it is read (framework §1.3, home.pin).
  const cork = useRef<HTMLDivElement>(null);
  const incident = useRef<HTMLElement>(null);
  const incidentHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!focusIncident) return;
    const frame = window.requestAnimationFrame(() => {
      incident.current?.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
      incidentHeading.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusIncident]);
  const [poolOpen, setPoolOpen] = useState(false);
  const poolButton = useRef<HTMLButtonElement>(null);
  const closePool = () => { setPoolOpen(false); poolButton.current?.focus(); };
  const [pinned, setPinned] = useState(() => pinnedBulletins() as PinnedNotice[]);
  const read = (id: string) => { markBulletinRead(id); setPinned((now) => now.filter((entry) => entry.id !== id)); };
  const answer = () => withMatchTable((matchTable) => {
    launch({ mode: "quick-duel", fighterId: you.catalogId, opponentId: them.catalogId, seed: board.seed, table: matchTable("incident", board.incident.table), difficulty: "certified", event: { kind: "incident", id: `${board.incident.id}-${board.week}` }, auto: OFFERS_AUTO });
  });
  const head = <header className="bulletin-head"><span className="home-block-tab" aria-hidden="true" /><div><h2 id="bulletin-title">Department Bulletin</h2><p>Week of {dayLabel(board.startDay)}. New notices every Monday, the same for every agent.</p></div></header>;
  return <section className={inFolder ? "bulletin is-in-folder" : "shell bulletin"} aria-labelledby={inFolder ? undefined : "bulletin-title"} aria-label={inFolder ? `Department Bulletin, week of ${dayLabel(board.startDay)}` : undefined}>
    {!inFolder && head}
    <BulletinSteps cork={cork} />
    <div ref={cork} className="bulletin-cork" data-pager-ignore={inFolder ? "" : undefined}>
      {pinned.map((notice) => <WorldNotice key={notice.id} notice={notice} onRead={() => read(notice.id)} />)}
      <article ref={incident} className="bulletin-notice bulletin-notice--incident" aria-labelledby="bulletin-incident-title">
        <i className="bulletin-pin" aria-hidden="true" />
        <span className="bulletin-kicker">Play · Incident of the week</span>
        <h3 ref={incidentHeading} id="bulletin-incident-title" tabIndex={-1}>{board.incident.title}</h3>
        <p>{board.incident.notice}</p>
        <FieldSettings table={board.incident.table} />
        <p className="bulletin-matchup">You play <b>{you.name}</b> against <b>{them.name}</b> (computer). Finish the bout to file this week’s incident.</p>
        <button type="button" className="button primary" onClick={answer}>Answer the incident</button>
      </article>
      <OfficePoolNotice week={board.week} roster={POOL_ROSTER} open={poolOpen} onToggle={() => (poolOpen ? closePool() : setPoolOpen(true))} buttonRef={poolButton} />
      <RivalryNotice />
      {problem && <KataNotice problem={problem} />}
      {featured && <FighterNotice fighter={featured} filesOpen={filesOpen} />}
      {rivalry && <GrievanceNotice rivalry={rivalry} />}
    </div>
    {poolOpen && <div id="office-pool-sheet"><Suspense fallback={<p className="bulletin-loading" role="status">Opening the pool…</p>}>
      <OfficePoolSheet week={board.week} roster={POOL_ROSTER} table={board.incident.table} onClose={closePool} />
    </Suspense></div>}
  </section>;
}

type PinnedNotice = { id: string; headline: string; body: string };
type Rivalry = ReturnType<typeof allRivalries>[number];

/** A Story Mode World Change, pinned until it is read. */
function WorldNotice({ notice, onRead }: { notice: PinnedNotice; onRead: () => void }) {
  return <article className="bulletin-notice bulletin-notice--world">
    <i className="bulletin-pin" aria-hidden="true" />
    <span className="bulletin-kicker">Story Mode · the world changed</span>
    <h3>{notice.headline}</h3>
    {notice.body && <p>{notice.body}</p>}
    <div className="bulletin-world-actions">
      <button type="button" className="button ghost" onClick={() => navigate({ page: "campaigns", story: {} })}>What changed</button>
      <button type="button" className="button ghost" onClick={onRead}>Got it</button>
    </div>
  </article>;
}

function KataNotice({ problem }: { problem: (typeof KATA_POOL)[number] }) {
  return <article className="bulletin-notice bulletin-notice--kata">
    <i className="bulletin-pin" aria-hidden="true" />
    <span className="bulletin-kicker">Practice form of the week</span>
    <h3>No. {problem.number}: {problem.title}</h3>
    <p>{problem.brief}</p>
    <button type="button" className="button ghost" onClick={() => launchKata(problem)}>Solve it</button>
  </article>;
}

function FighterNotice({ fighter, filesOpen }: { fighter: Fighter; filesOpen: boolean }) {
  return <article className="bulletin-notice bulletin-notice--fighter">
    <i className="bulletin-pin" aria-hidden="true" />
    <span className="bulletin-kicker">Employee of the week</span>
    <img src={fighterIllustrationUrl(fighter)} alt="" loading="lazy" />
    <h3>{fighter.name}</h3>
    {fighter.flavorText && <p>“{fighter.flavorText}”</p>}
    {filesOpen && <button type="button" className="button ghost" onClick={() => navigate({ page: "personnel", fighterId: fighter.catalogId })}>Read their file</button>}
  </article>;
}

function GrievanceNotice({ rivalry }: { rivalry: Rivalry }) {
  return <article className="bulletin-notice bulletin-notice--rivalry">
    <i className="bulletin-pin" aria-hidden="true" />
    <span className="bulletin-kicker">Grievance on file</span>
    <h3>{rivalry.name}</h3>
    <p><b>{byId.get(rivalry.fighters[0])?.name}</b>: “{rivalry.lines[0]}”</p>
    <p><b>{byId.get(rivalry.fighters[1])?.name}</b>: “{rivalry.lines[1]}”</p>
  </article>;
}

/**
 * On a phone the notices swipe sideways one at a time: this says which one is showing and steps with 44px buttons, so
 * the board is not swipe-only (mobile audit shell-9). Hidden wider than a phone, where every notice shows. It comes
 * before the notices, so Tab reaches Previous/Next before any notice's own buttons, and a notice that takes focus
 * slides wholly into view (UX-07).
 */
function BulletinSteps({ cork }: { cork: React.RefObject<HTMLDivElement | null> }) {
  const [at, setAt] = useState(0);
  const [labels, setLabels] = useState<string[]>([]);
  useEffect(() => {
    const strip = cork.current;
    if (!strip) return;
    const read = () => {
      const notes = Array.from(strip.children) as HTMLElement[];
      setLabels(notes.map((note) => note.querySelector("h3")?.textContent?.trim() ?? "Notice"));
      const centre = strip.scrollLeft + strip.clientWidth / 2;
      setAt(Math.max(0, notes.findIndex((note) => note.offsetLeft + note.offsetWidth > centre)));
    };
    const reveal = (event: FocusEvent) => {
      const note = Array.from(strip.children).find((child) => child.contains(event.target as Node)) as HTMLElement | undefined;
      const box = note?.getBoundingClientRect(), frame = strip.getBoundingClientRect();
      if (note && box && (box.left < frame.left || box.right > frame.right)) note.scrollIntoView({ inline: "center", block: "nearest", behavior: paperScrollBehavior() });
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(strip, { childList: true });
    strip.addEventListener("scroll", read, { passive: true });
    strip.addEventListener("focusin", reveal);
    return () => { observer.disconnect(); strip.removeEventListener("scroll", read); strip.removeEventListener("focusin", reveal); };
  }, [cork]);
  const go = (index: number) => (cork.current?.children[index] as HTMLElement | undefined)?.scrollIntoView({ inline: "center", block: "nearest", behavior: paperScrollBehavior() });
  if (labels.length < 2) return null;
  return <div className="bulletin-steps">
    <button type="button" onClick={() => go(at - 1)} disabled={at <= 0} aria-label={at ? `Previous notice: ${labels[at - 1]}` : "Previous notice"}>‹</button>
    <span aria-live="polite"><strong>{labels[at]}</strong> <small>{at + 1} of {labels.length}</small></span>
    <button type="button" onClick={() => go(at + 1)} disabled={at >= labels.length - 1} aria-label={at < labels.length - 1 ? `Next notice: ${labels[at + 1]}` : "Next notice"}>›</button>
  </div>;
}

/**
 * The Field settings an incident changes, said plainly under its notice. "Tempo has been suspended" means the Tempo
 * rule (whoever goes first holds a once-a-round bonus) is off at that table. Speed still decides who goes first.
 */
function FieldSettings({ table }: { table: { tempo: boolean; locations: boolean } }) {
  const disabledRules = [
    ...(!table.tempo ? [{ id: "tempo-advantage", label: "Tempo", summary: "No Tempo bonus. Speed still decides who goes first." }] : []),
    ...(!table.locations ? [{ id: "location", label: "Locations", summary: "No Locations." }] : []),
  ];
  if (!disabledRules.length) return null;
  return <>
    <p className="bulletin-field">{disabledRules.map(({ summary }) => summary).join(" ")}</p>
    <details className="bulletin-field-rules">
      <summary>Field rules</summary>
      <ul>{disabledRules.map(({ id, label }) => <li key={id}><Term id={id}>{label}</Term></li>)}</ul>
    </details>
  </>;
}
