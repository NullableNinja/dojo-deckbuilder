// Bottom-sheet cards over the board (framework S6, S7, S9): an event or a space's choice with each option's cost shown
// before you choose, the tier-up's pick 1 of 3, a crossroads, and the bout card (the VS screen). The options are the
// engine's queued decision as they stand; whether one can be taken is the engine's legalActions. The board's top strip
// stays visible above the sheet. A sheet is a decision, so Escape does not dismiss it.
import { trapTab } from "../ui/focus-trap";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CampaignControlStatus } from "../ui/campaign-control-status.tsx";
import { perkName, perkRest } from "./perk-name.ts";
import { useModalDialog } from "../ui/modal-dialog";
import { sagaNames, sagaPortrait, sagaSprite, sagaStoryArt } from "./story-assets";
import { choiceTitle, deckRows, deskItemView, optionView, spaceName, spaceRows, type BoutPay, type Decision, type Option, type RunEnv, type SpaceInfo } from "./story-view.ts";
import { useOddsList } from "./story-odds";
import { quickFileBlock, type Odds } from "./odds-cache";
import { percent } from "../../engine/story/odds.mjs";
import { sagaTable } from "./story-launch";
import { SpaceGlyph } from "./story-board";
import { SagaCardInspect, SagaCardPages } from "./story-card";
import { storyPayTerms } from "./story-pay";

const DELIVERY: Record<string, string> = { night_book: "Night Book", memo: "Memo", sticky_note: "Sticky note", overheard: "Overheard", cast: "", minutes: "Minutes", bulletin: "Bulletin", narrator_caption: "Narrator", receipt: "Receipt" };
const SOURCE: Record<string, string> = { event: "Event", space: "Space", offer: "Pick one", levelUp: "Tier up" };

function SpaceVignette({ kind }: { kind?: string }) {
  const image = sagaStoryArt("vignettes", kind);
  return image ? <img className="saga-space-vignette" data-board-piece="vignette" src={image} alt="" width={1080} height={720} /> : null;
}

/** The sheet itself: a native modal dialog at the bottom of the screen, its first control focused. Escape dismisses only
 * a sheet that is not a decision (`onDismiss`). */
export function Sheet({ label, tone = "paper", onDismiss, children }: { label: string; tone?: "paper" | "certify" | "bout"; onDismiss?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useModalDialog(ref, true);
  // The marked target first (a selector list matches in document order, so an earlier button would win), else the first.
  useEffect(() => { (ref.current?.querySelector<HTMLElement>("[data-autofocus]") ?? ref.current?.querySelector<HTMLElement>("button:not([disabled])"))?.focus(); }, []);
  return <dialog ref={ref} className={`saga-sheet tone-${tone}`} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onDismiss?.(); }} onKeyDown={(event) => trapTab(event, ref.current)}>
    <div className="saga-sheet-paper"><span id={titleId} className="sr-only">{label}</span>{children}</div>
  </dialog>;
}

function textOf(text: unknown): { delivery: string | null; text: string }[] {
  if (typeof text === "string") return [{ delivery: null, text }];
  return Array.isArray(text) ? text.map((entry: { delivery?: string; text?: string } | string) => typeof entry === "string" ? { delivery: null, text: entry } : { delivery: entry.delivery ?? null, text: entry.text ?? "" }) : [];
}

/** One option as a button: what it is, what it costs (first) and what it gives. */
function OptionButton({ option, unavailable, details = [], onPick, autoFocus, recommended = false }: { option: Option; unavailable: string | null; details?: string[]; onPick: () => void; autoFocus?: boolean; recommended?: boolean }) {
  const view = optionView(option, sagaNames);
  return <button type="button" className={`saga-option${view.walkAway ? " is-quiet" : ""}${recommended ? " is-recommended" : ""}`} disabled={unavailable !== null} onClick={onPick} data-autofocus={autoFocus ? "" : undefined}>
    {recommended && <span className="saga-option-auto">Auto's pick</span>}
    <b>{view.label}</b>
    {view.text && <span className="saga-option-text">{view.text}</span>}
    <span className="saga-option-terms">
      {view.costs.map((cost) => <i key={cost} className="is-cost">{cost}</i>)}
      {view.gains.filter((gain) => gain !== view.label && !(details.length && gain === "A Desk Item")).map((gain) => <i key={gain}>{gain}</i>)}
      {details.map((detail) => <i key={detail}>{detail}</i>)}
      {view.gamble.length > 0 && <i className="is-gamble">Could be: {view.gamble.join(" / ")}</i>}
      {view.nothing && <i className="is-none">Nothing</i>}
      {unavailable && <i className="is-cost">{unavailable}</i>}
    </span>
  </button>;
}

/** `recommended`: on Auto-continue, the option Auto would take in an event (the story stays the player's: one tap, marked). */
export function ChoiceSheet({ decision, env, onChoose, recommended = null }: { decision: Extract<Decision, { kind: "choice" }>; env: RunEnv; onChoose: (index: number) => void; recommended?: number | null }) {
  const { pending, options } = decision;
  const lines = textOf(pending.text);
  const voice = DELIVERY[pending.delivery ?? lines[0]?.delivery ?? ""] ?? "";
  // A card on offer is shown whole, one per page, with Take as its own button (SM2-163, SM2-164).
  const cards = options.filter(({ option }) => option.card);
  const rest = options.filter(({ option }) => !option.card);
  const title = choiceTitle(pending.title);
  return <Sheet label={title ?? "A choice"}>
    <header className="saga-sheet-head">
      <span className="saga-eyebrow">{SOURCE[pending.source] ?? "Choice"}{pending.rarity && pending.rarity !== "common" ? ` · ${pending.rarity}` : ""}{voice ? ` · ${voice}` : ""}</span>
      <h2>{title ?? "Choose"}</h2>
    </header>
    <SpaceVignette kind={pending.space} />
    {lines.map((line, index) => <p key={index} className={`saga-voice is-${line.delivery ?? pending.delivery ?? "plain"}`}>{line.text}</p>)}
    {cards.length > 0 && <SagaCardPages label="Cards on offer" autoFocus offers={cards.map(({ option, index, unavailable }) => {
      const view = optionView(option, sagaNames);
      return { key: index, cardId: option.card!, take: { label: view.costs.length ? "Buy" : "Take", terms: [...view.costs, ...view.gains.filter((gain) => !gain.startsWith("Add "))], disabled: unavailable, onTake: () => onChoose(index) } };
    })} />}
    <div className="saga-options">{rest.map(({ option, index, unavailable }, at) => <OptionButton key={index} option={option} unavailable={unavailable} details={option.deskItem ? deskItemView(env, option.deskItem, sagaNames).effects : []} autoFocus={recommended === null ? !cards.length && at === 0 : index === recommended} recommended={index === recommended} onPick={() => onChoose(index)} />)}</div>
  </Sheet>;
}

/** Tier up: pick one perk of three (framework S7): select, then Take; Reroll the offer while it has one. */
export function LevelUpSheet({ decision, odds, onChoose }: { decision: Extract<Decision, { kind: "levelUp" }>; odds?: (option: Option) => string | null; onChoose: (index: number) => void }) {
  const perks = decision.options.filter(({ option }) => !option.internal);
  const extras = decision.options.filter(({ option }) => option.internal);
  const [picked, setPicked] = useState(perks[0]?.index ?? 0);
  const groupId = useId();
  const chosen = perks.find((entry) => entry.index === picked);
  return <Sheet label={`${decision.pending.title}: pick one`} tone="certify">
    <header className="saga-sheet-head">
      <span className="saga-eyebrow">Tier up{decision.more > 0 ? ` · ${decision.more} more after this` : ""}</span>
      <h2 id={groupId}>{decision.pending.title} · pick one</h2>
    </header>
    <div className="saga-perks" role="radiogroup" aria-labelledby={groupId} onKeyDown={(event) => {
      // Enter takes the perk under focus (a radio group's default action); Space and a tap only pick it.
      if (event.key === "Enter") { event.preventDefault(); onChoose(picked); return; }
      const at = perks.findIndex((entry) => entry.index === picked);
      const move = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[event.key];
      if (!move) return;
      event.preventDefault();
      const next = perks[(at + move + perks.length) % perks.length];
      setPicked(next.index);
      (event.currentTarget.querySelector(`[data-perk="${next.index}"]`) as HTMLElement | null)?.focus();
    }}>
      {perks.map(({ option, index, legal }) => {
        const delta = odds?.(option) ?? null;
        const kind = `${option.board ? "Board" : "Bout"}${option.rarity && option.rarity !== "common" ? ` · ${option.rarity}` : ""}${option.unlocked ? " · unlocked" : ""}`;
        // A short name (the perk and its effect in a dozen words); the rest is its description (A11Y-D27).
        const described = [perkRest(option.label, option.text), `${kind} perk.`, delta, option.tags?.join(", ")].filter(Boolean).join(" ");
        return <button type="button" role="radio" key={index} data-perk={index} aria-checked={picked === index} tabIndex={picked === index ? 0 : -1} disabled={!legal} data-autofocus={picked === index ? "" : undefined}
          aria-label={perkName(option.label, option.text)} aria-describedby={`${groupId}-perk-${index}`}
          className={`saga-perk rarity-${option.rarity ?? "common"}`} onClick={() => setPicked(index)} onDoubleClick={() => onChoose(index)}>
          <span id={`${groupId}-perk-${index}`} hidden>{described}</span>
          <span className="saga-perk-kind">{kind}</span>
          <b>{option.label}</b>
          {option.text && <span>{option.text}</span>}
          {delta && <em className="saga-odds">{delta}</em>}
          {(option.tags?.length ?? 0) > 0 && <small>{option.tags!.join(" · ")}</small>}
        </button>;
      })}
    </div>
    {decision.pending.tagMeter && <TagMeter meter={decision.pending.tagMeter} />}
    <div className="saga-sheet-actions">
      <button type="button" className="saga-primary" disabled={!chosen?.legal} onClick={() => onChoose(picked)}>Take {chosen?.option.label ?? "it"}</button>
      {extras.map(({ option, index, legal }) => <button key={index} type="button" className="saga-ghost" disabled={!legal} onClick={() => onChoose(index)}>{option.label}</button>)}
    </div>
  </Sheet>;
}

/** The Mastery meter under a tier-up, when the engine sends one (tag → picks so far). */
function TagMeter({ meter }: { meter: unknown }) {
  const entries = meter && typeof meter === "object" ? Object.entries(meter as Record<string, number>).filter(([, count]) => typeof count === "number" && count > 0) : [];
  return entries.length ? <p className="saga-tag-meter">Picked so far: {entries.map(([tag, count]) => `${tag.charAt(0).toUpperCase()}${tag.slice(1)} ×${count}`).join(" · ")}</p> : null;
}

/** A crossroads in the middle of a move: which way the peg goes on, with the next spaces down each branch (SM2-057). */
export function BranchSheet({ decision, space, onPick }: { decision: Extract<Decision, { kind: "branch" }>; space: (id: string) => { kind: string; label?: string | null; wing?: string | null } | undefined; onPick: (to: string) => void }) {
  return <Sheet label="Which way?">
    <header className="saga-sheet-head"><span className="saga-eyebrow">Crossroads</span><h2>Which way?</h2></header>
    <div className="saga-options">{decision.options.map((to, index) => {
      const next = space(to);
      const ahead = decision.ahead[to] ?? [{ id: to, kind: next?.kind ?? "" }];
      const nameOf = (entry: { id: string; kind: string }) => space(entry.id)?.label ?? spaceName(entry.kind);
      return <button key={to} type="button" className="saga-option is-way" data-autofocus={index === 0 ? "" : undefined} onClick={() => onPick(to)}
        aria-label={`${next?.label ?? spaceName(next?.kind ?? "")}, ${spaceName(next?.kind ?? "")}${next?.wing ? `, into the ${next.wing} wing` : ""}. Then ${ahead.slice(1).map(nameOf).join(", ") || "nothing yet"}`}>
        <b>{next?.label ?? spaceName(next?.kind ?? "")}</b>
        <span className="saga-option-text">{spaceName(next?.kind ?? "")}{next?.wing && ` · ${next.wing} wing`}</span>
        <span className="saga-way-ahead" aria-hidden="true">{ahead.map((entry, at) => <span key={`${entry.id}-${at}`} className="saga-way-step"><SpaceGlyph kind={entry.kind} /><small>{nameOf(entry)}</small></span>)}</span>
      </button>;
    })}</div>
  </Sheet>;
}

const BOUT_WORDS: Record<string, string> = { fight: "Fight", elite: "Elite fight", boss: "Boss fight", carbon: "Fight" };

/**
 * The bout card (framework S9): both fighters and their HP, who fights and with what kit, the odds in brass (the engine's
 * tally from a fixed seed set, measured in a worker), and three ways in with the pay printed on each: Fight it myself
 * (the real mat), Watch (Ringside's bout reel) and Quick-file (routine fights at the threshold or better). Story's Auto pays as by hand, so all three print the same pay.
 */
export function BoutSheet({ decision, scene, pay, prizes = null, onFight, onWatch, onQuick, onResume, onHandBack, quickBusy = false, reopenWatch = false }: {
  decision: Extract<Decision, { kind: "bout" }>;
  /** The scene card: the place the bout opens in (its backdrop, or the paper placeholder with its name). */
  scene?: { art: string | undefined; place: string };
  pay: BoutPay;
  /** What a win hands over, by name (an elite's Desk Items and perk, a pick's cards), or null. */
  prizes?: string | null;
  onFight: (restart?: true) => void;
  onWatch?: () => void;
  /** Quick-file with the odds that allowed it. */
  onQuick?: (odds: Odds) => void;
  /** The bout is already on the mat, mid-fight: go back to it. */
  onResume?: () => void;
  /** Hand back (SM2-134): a bout taken over and left on the mat goes back to Ringside to finish. */
  onHandBack?: () => void;
  /** Quick-file is out in its worker: the other ways in wait, so its late result cannot overwrite a bout taken elsewhere. */
  quickBusy?: boolean;
  /** This bout's Ringside reel was cut off mid-bout (a reload, an app the phone closed): it opens again at once. The
   *  sheet is only up for a bout Auto-continue doesn't take, so this never races Auto-continue's own relaunch. */
  reopenWatch?: boolean;
}) {
  useEffect(() => { if (reopenWatch) onWatch?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, as the sheet opens
  const bout = decision.bout;
  const you = sagaSprite(bout.protagonistId, "ready-stance");
  const them = sagaSprite(bout.opponentId, bout.kind === "boss" ? "taunt" : "ready-stance");
  const yourSeat = bout.seats?.[0] ?? {};
  const { odds: [odds], failed: [failed] } = useOddsList([bout], sagaTable());
  const blocked = quickFileBlock(bout, odds, failed);
  const merit = storyPayTerms(bout.chapterId, Boolean(bout.chapterWon), bout.slot, bout.act);
  const meritWay = (atFull: string) => (merit.replay ? "Replay Merit" : merit.act ? "Act-rate Merit" : atFull);
  const changed = (yourSeat.deck?.length ?? 0) + (yourSeat.remove?.length ?? 0) > 0;
  const deck = changed ? `run deck ${signedCount(yourSeat.deck?.length ?? 0)} / −${yourSeat.remove?.length ?? 0}` : "starter deck";
  return <Sheet label={`${BOUT_WORDS[bout.kind] ?? "Fight"}: ${you.name} against ${them.name}`} tone="bout">
    <header className="saga-sheet-head"><span className="saga-eyebrow">{BOUT_WORDS[bout.kind] ?? "Fight"}{bout.pinned ? " · pinned" : ""}{bout.attempt ? ` · try ${bout.attempt + 1}` : ""} · lap {bout.lap} · level {bout.level}</span><h2>{you.name} <small>vs</small> {them.name}</h2></header>
    <div className="saga-vs">
      <Fighter sprite={you.url} portrait={sagaPortrait(bout.protagonistId)} name={you.name} hp={`${yourSeat.hp ?? "?"}/${yourSeat.maxHp ?? "?"}`} side="you" />
      <b className="saga-vs-mark" aria-hidden="true">VS</b>
      {/* A Boss fight's Boss keeps its profile's HP (shown on the mat and in Ringside), not the run's scaling. */}
      <Fighter sprite={them.url} portrait={sagaPortrait(bout.opponentId)} name={them.name} hp={bout.bossFight ? null : String(bout.opponentHp ?? "?")} side="them" />
    </div>
    {scene && <figure className="saga-vs-scene">
      {scene.art ? <img src={scene.art} alt="" decoding="async" loading="lazy" /> : <span className="saga-vs-scene-placeholder" aria-hidden="true" />}
      <figcaption>{scene.place}</figcaption>
    </figure>}
    <p className="saga-who"><span className="saga-loan">Story loan</span> You fight as <b>{you.name}</b> · ♥ {yourSeat.hp ?? "?"}/{yourSeat.maxHp ?? "?"} · {deck}{yourSeat.focus ? ` · Focus ${signedCount(yourSeat.focus)}` : ""}</p>
    {/* A Boss fight seats a corner of three that tags in and out (Boss Blitz): who stands behind the lead. */}
    {bout.bossFight?.corner?.length ? <p className="saga-who"><b>Your corner</b> {[bout.protagonistId, ...bout.bossFight.corner].map((id: string) => sagaNames.fighter(id)).join(" / ")} · tag in during the fight</p> : null}
    {prizes && <p className="saga-prize-line"><b>Win prize</b> pick one: {prizes}</p>}
    <BoutDecks decks={bout.decks} added={yourSeat.deck ?? []} you={you.name} them={them.name} />
    <p className="saga-odds-line" role="status">{odds ? <>Odds if Auto fights: <b>{percent(odds.win)}</b>{odds.win > 0 ? (odds.hpLost > 0 ? ` · about −${odds.hpLost} HP on a win` : " · no HP lost on a win") : ""}</> : failed ? "Odds unavailable right now." : "Measuring the odds…"}</p>
    <details className="saga-decks">
      <summary><b>Career Merit</b> <span>{merit.replay ?? merit.act ?? "Paid per eligible bout"}</span></summary>
      <p className="saga-note">Win or lose, a bout earns Merit after {merit.minRounds} completed rounds.{merit.autoRate ? ` ${merit.autoRate}` : ""} Story bouts are exempt from the Timesheet.</p>
    </details>
    <CampaignControlStatus className="saga-note" owner="player" next={onResume
      ? onHandBack ? "Resume the saved round yourself or hand that round back to Ringside." : "Resume the saved round yourself."
      : "Choose how to play this bout. Board Autopilot waits here."} />
    {onResume && <details className="saga-decks"><summary>Restart options</summary>
      <p className="saga-note">Restarting replaces the current round with a new bout from the first bell.</p>
      <button type="button" className="saga-ghost" onClick={() => onFight(true)}>Restart from round 1</button>
    </details>}
    <div className="saga-sheet-actions is-ways">
      {onResume ? <button type="button" className="saga-primary" data-autofocus="" onClick={onResume}>Resume saved round</button>
        : <button type="button" className="saga-primary saga-way" data-autofocus="" disabled={quickBusy} onClick={() => onFight()}><b>Fight it myself</b><small>{meritWay("Full Merit")} · {pay.fight}</small></button>}
      {onResume && onHandBack && <button type="button" className="saga-ghost" onClick={onHandBack}>Hand back to Ringside</button>}
      {onWatch && !onResume && <button type="button" className="saga-ghost saga-way" disabled={quickBusy} onClick={onWatch}><b>Watch in Ringside</b><small>{meritWay(merit.autoWay)} · {pay.watch}</small></button>}
      {!onResume && onQuick && <button type="button" className="saga-ghost saga-way" disabled={Boolean(blocked) || quickBusy} onClick={() => odds && onQuick(odds)}>
        <b>{quickBusy ? "Filing…" : "Quick-file"}</b><small>{blocked ?? `${meritWay(merit.autoWay)} · ${pay.quick ?? ""}`}</small>
      </button>}
    </div>
    {merit.payLine && (onWatch || onQuick) && !onResume && <p className="saga-note">{merit.payLine}</p>}
  </Sheet>;
}

/**
 * Both decks before the bout (SM2-165): the opponent's whole deck and yours, the rarest cards first, each one a button
 * that opens the card. Folded under one line so the bout card stays short; the opponent's deck opens first.
 */
function BoutDecks({ decks, added, you, them }: { decks?: string[][]; added: string[]; you: string; them: string }) {
  const [seat, setSeat] = useState<0 | 1>(1);
  const [inspect, setInspect] = useState<string | null>(null);
  if (!decks?.length) return null;
  const rows = deckRows(decks[seat] ?? [], seat === 0 ? added : []);
  return <details className="saga-decks">
    <summary><b>Decks</b> <span>{them}: {decks[1]?.length ?? 0} cards · {you}: {decks[0]?.length ?? 0}</span></summary>
    <div className="saga-decks-tabs" role="tablist" aria-label="Whose deck">
      {([1, 0] as const).map((at) => <button key={at} type="button" role="tab" aria-selected={seat === at} className={seat === at ? "is-on" : ""} onClick={() => setSeat(at)}>{at === 1 ? `${them}'s deck` : "Your deck"} · {decks[at]?.length ?? 0} cards</button>)}
    </div>
    <ul className="saga-deck-list" role="tabpanel" aria-label={seat === 1 ? `${them}'s deck` : "Your deck"}>
      {rows.map((row) => <li key={row.cardId}><button type="button" onClick={() => setInspect(row.cardId)}>
        <span>{sagaNames.card(row.cardId)}</span>{row.added && <i>Added this run</i>}<b>×{row.copies}</b>
      </button></li>)}
    </ul>
    {inspect && <SagaCardInspect id={inspect} onClose={() => setInspect(null)} />}
  </details>;
}

const signedCount = (amount: number) => `${amount >= 0 ? "+" : "−"}${Math.abs(amount)}`;

function Fighter({ sprite, portrait, name, hp, side }: { sprite: string | undefined; portrait: string | undefined; name: string; hp: string | null; side: "you" | "them" }) {
  const art = sprite ?? portrait;
  return <figure className={`saga-vs-fighter is-${side}`}>
    {art ? <img src={art} alt="" decoding="async" /> : <span className="saga-silhouette" aria-hidden="true" />}
    <figcaption><b>{name}</b><span>{hp === null ? "Boss fight" : `♥ ${hp}`}</span></figcaption>
  </figure>;
}

/**
 * The chapter menu (the strip's menu button): back to the board, or back to the chapters with the run kept. A short
 * reminder of how the board works sits under the buttons.
 */
export function MenuSheet({ chapterTitle, loan, onResume, onExit, fast = false, onFast, inventory }: { chapterTitle: string; loan?: string; onResume: () => void; onExit: () => void; fast?: boolean; onFast?: (fast: boolean) => void; inventory?: ReactNode }) {
  return <Sheet label={`Chapter menu: ${chapterTitle}`} onDismiss={onResume}>
    <header className="saga-sheet-head"><span className="saga-eyebrow">Chapter menu</span><h2>{chapterTitle}</h2></header>
    {onFast && <label className="saga-check saga-menu-check"><input type="checkbox" checked={fast} onChange={(event) => onFast(event.target.checked)} /><span>Fast animations <small>(dice, hops and sheets at twice the speed)</small></span></label>}
    {inventory}
    <div className="saga-sheet-actions">
      <button type="button" className="saga-primary" data-autofocus="" onClick={onResume}>Resume board</button>
      <button type="button" className="saga-ghost" onClick={onExit}>Save and view chapters</button>
    </div>
    <p className="saga-note">Your run is saved after every move, so you can leave and pick it up again. Roll two dice, keep one: both landing spaces light up first. Story stops halt the peg; the boss gate opens after the laps and the story are done.</p>
    {loan && <p className="saga-note"><b>Story loan</b> You play as {loan} for this arc. A loan leaves your collection as it is.</p>}
    <details className="saga-decks"><summary><b>Map legend</b></summary>
      <p className="saga-note">A dotted brass ring marks a board-bonus space: one to land on, or where to pick up or (a double ring) bring what you carry. A dashed ember ring is a space to keep clear of for the bonus. <SpaceGlyph kind="story" /> Story stops advance the case. <SpaceGlyph kind="boss-gate" /> The boss gate waits for the required laps and story stops. Tap any space on the board to see what it does when you land on it or pass it.</p>
    </details>
    <details className="saga-decks"><summary><b>When Autopilot pauses</b></summary>
      <p className="saga-note">Auto-roll throws the only available pair. Auto-path also chooses a die to keep. Both wait for you at crossroads, events, scenes, shops and bouts.</p>
    </details>
  </Sheet>;
}

/**
 * A space's info sheet (SM2-046, SM2-124): tapping any space opens the same bottom sheet over the board with what it
 * does on landing, on passing and on an exact landing, whether it counts toward the goal, and its record. Read only:
 * it is not a decision, so Escape and Close dismiss it.
 */
export function SpaceSheet({ info, wingLabel, onClose }: { info: SpaceInfo; wingLabel?: string | null; onClose: () => void }) {
  const name = info.label ?? spaceName(info.kind);
  return <Sheet label={`${name}: what this space does`} onDismiss={onClose}>
    <header className="saga-sheet-head saga-space-head"><span className="saga-space-badge" aria-hidden="true"><SpaceGlyph kind={info.kind} /></span><span className="saga-eyebrow">{spaceName(info.kind)}</span><h2>{name}</h2></header>
    <SpaceVignette kind={info.kind} />
    <dl className="saga-space-rows">{spaceRows(info, sagaNames, wingLabel).map((row) => <div key={row.heading}><dt>{row.heading}</dt>{row.lines.map((line) => <dd key={line}>{line}</dd>)}</div>)}</dl>
    <div className="saga-sheet-actions"><button type="button" className="saga-ghost" data-autofocus="" onClick={onClose}>Close</button></div>
  </Sheet>;
}
