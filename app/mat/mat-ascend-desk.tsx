// The table mat's Upgrade desk: the Market and the Belt Check stations. Escape closes it through an escape layer
// (app/shell/escape-layers.ts), so a card inspector opened from a Market card takes the first Escape for itself.

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { type EngineAction, type EngineGame, type EngineSeat } from "./engine-session.ts";
import { ASCEND_STATIONS, promotionComboReward } from "./mat-view.ts";
import { beltRequirements, beltRoad, promotionThisTurn, stripeStatus, type BeltRequirements, type BeltStop, type StripeStatus } from "../career/belt-progress.ts";
import { END_TURN_WORDS, type DeskView, useSeats, type MatCard } from "./mat-parts";
import { durabilityOn } from "./durability";
import { WearGlyph } from "./durability-parts";
import { useBackCloses } from "../shell/use-back-closes";
import { openEscapeLayer } from "../shell/escape-layers.ts";
import { PlayCard } from "./mat-hand-fan";
import { useSheetTabTrap } from "./sheet-tab-trap";

const STATION_NAME: Record<DeskView, string> = { market: "Buy", belt: "Belt" };
const STATION_TITLE: Record<DeskView, string> = { market: "Acquisition Desk", belt: "Belt Check" };

/** What the player should do at this station, in one sentence (live Ascend only). `following` is the next step, if any. */
function stationCoach(view: DeskView, following: DeskView | undefined, req: BeltRequirements, affordable: number, healHp: number | null): string {
  if (req.ready && view !== "belt") return `You qualify for ${req.next?.name} Belt. Open the Belt step to promote.`;
  if (healHp !== null && view !== "belt") return `You hold a Training Stripe: spend it in the Belt step to recover ${healHp} HP.`;
  const onward = following ? `go on to the ${STATION_NAME[following]} step.` : "finish your turn.";
  if (view === "market") return affordable ? `Optional: buy up to what your Focus allows (${affordable} card${affordable === 1 ? "" : "s"} in reach). Then ${onward}` : `Nothing in the Market is in reach with your Focus. ${onward.replace(/^./, (letter) => letter.toUpperCase())}`;
  if (healHp !== null && !req.ready) return `Spend a Training Stripe to recover ${healHp} HP, or work toward ${req.next?.name ?? "the next"} Belt. Then finish your turn.`;
  return req.ready ? `Promote to ${req.next?.name} Belt, then finish your turn.` : `${req.nextStep} Then finish your turn.`;
}

function StripeRack({ stripes, live, recover, onAct }: { stripes: StripeStatus; live: boolean; recover?: EngineAction; onAct: (action: EngineAction) => void }) {
  return <div className={`belt-stripes${recover ? " is-ready" : ""}`} role="group" aria-label="Training Stripes">
    <header><span>Training Stripes</span><b>{stripes.held} of {stripes.max} held</b></header>
    <div className="belt-stripe-rack" role="img" aria-label={`${stripes.held} of ${stripes.max} Training Stripes held`}>{Array.from({ length: stripes.max }, (_, index) => <i key={index} className={index < stripes.held ? (stripes.provisional && index === stripes.held - 1 ? "is-new" : "is-held") : ""} />)}</div>
    <p>Spend one to recover {stripes.healHp} HP instead of promoting (one Belt Check action per turn). {stripes.howEarned}</p>
    {live && (recover
      ? <button type="button" className="button primary" onClick={() => onAct(recover)}>Spend a Stripe: recover {stripes.healHp} HP</button>
      : <p className="belt-stripe-blocker" role="status">{stripes.blocker}</p>)}
  </div>;
}

export function BeltCheck({ game, seat, req, live, promote, recover, onAct }: { game: EngineGame; seat: EngineSeat; req: BeltRequirements; live: boolean; promote?: EngineAction; recover?: EngineAction; onAct: (action: EngineAction) => void }) {
  const stripes = stripeStatus(game, seat, Boolean(recover));
  const belts = game.definition.progression.belts;
  const road = beltRoad(game, seat);
  const promoted = promotionThisTurn(game, seat);
  const next = road.find((stop) => stop.state === "next") ?? null;
  // What a promotion pays in Combos: the rules' draft (engine comboLearningRules), never a fixed card.
  const comboReward = promotionComboReward(game);
  return <section className="ascend-belt belt-panel">
    {promoted && <div className="belt-receipt" role="status"><span className="belt-receipt-stamp" aria-hidden="true">CERTIFIED</span><span className="eyebrow">Promotion filed</span><b>{promoted.name} Belt</b><BeltPayout stop={promoted} fighter={seat.character.name} gained /></div>}
    <span className="eyebrow">Certification ledger</span><h3>{belts[seat.beltIndex].name} Belt · {seat.xp} XP</h3>
    <div className="belt-track">{belts.map((belt, index) => <span className={index <= seat.beltIndex ? "earned" : ""} key={belt.name} style={{ "--belt-rank": belt.color } as CSSProperties} title={`${belt.name} Belt · ${belt.xp} XP · ${belt.exam.title}`}>{belt.name.slice(0, 1)}</span>)}</div>
    {req.next ? <div className={`belt-checklist${req.ready ? " is-ready" : ""}`} role="group" aria-label={`Requirements for ${req.next.name} Belt`}>
      <header><span>Next: {req.next.name} Belt</span></header>
      {next && <div className="belt-payout-next"><span className="eyebrow">What {next.name} Belt pays</span><BeltPayout stop={next} fighter={seat.character.name} />{comboReward && <p className="belt-combo-reward"><span className="belt-payout-mark" aria-hidden="true">∞</span><span>{comboReward}</span></p>}</div>}
      <ul>
        <li className={req.xp.met ? "is-met" : ""}><i aria-hidden="true">{req.xp.met ? "✓" : ""}</i><div><b>{req.xp.have} of {req.xp.need} XP</b><small>{req.xp.met ? "Enough XP." : `${req.xp.need - req.xp.have} more to go. Each Honor, card effects and knockouts pay XP.`}</small><progress max={req.xp.need} value={Math.min(req.xp.have, req.xp.need)} aria-label="XP toward the next Belt" /></div></li>
        {req.exam && <li className={req.exam.done ? "is-met" : ""}><i aria-hidden="true">{req.exam.done ? "✓" : ""}</i><div><b>Exam: {req.exam.title}</b><small>{req.exam.summary}</small>
          {!req.exam.done && req.exam.steps.length > 0 && <ul className="belt-exam-steps">{req.exam.steps.map((step) => <li key={step.label} className={step.met ? "is-met" : ""}><i aria-hidden="true">{step.met ? "✓" : ""}</i>{step.label}</li>)}</ul>}
          {req.exam.done && <small>Exam passed.</small>}</div></li>}
        <li className={req.checkUsed ? "is-note" : "is-met"}><i aria-hidden="true">{req.checkUsed ? "!" : "✓"}</i><div><b>{req.checkUsed ? "Belt Check used this turn" : "Belt Check available"}</b><small>You may promote once per turn, during Ascend.</small></div></li>
      </ul>
      <p className="belt-next-step" role="status">{live ? req.nextStep : "Promotion opens during your Ascend."}</p>
      {promote && <button type="button" className="button primary belt-promote" onClick={() => onAct(promote)}>Promote to {req.next.name} Belt →</button>}
    </div> : <p className="belt-top-rank" role="status">Every available Belt has been certified.</p>}
    {stripes.enabled && <StripeRack stripes={stripes} live={live} recover={recover} onAct={onAct} />}
    <details className="belt-road">
      <summary>The road to Black Belt <small>what every promotion pays</small></summary>
      <ol>{road.map((stop) => <li key={stop.name} className={`is-${stop.state}`} style={{ "--belt-rank": stop.color } as CSSProperties}>
        <span className="belt-road-swatch" aria-hidden="true" />
        <div><b>{stop.name}</b><small>{stop.state === "earned" ? "Earned" : stop.state === "current" ? "Current" : `${stop.xp} XP`}</small></div>
        <BeltPayout stop={stop} fighter={seat.character.name} compact />
      </li>)}</ol>
    </details>
  </section>;
}

/** What one Belt pays: the perk every fighter gets, and the ability this fighter's own card unlocks there. */
function BeltPayout({ stop, fighter, gained = false, compact = false }: { stop: BeltStop; fighter: string; gained?: boolean; compact?: boolean }) {
  return <div className={`belt-payout${compact ? " is-compact" : ""}`}>
    {stop.perk && <p><span className="belt-payout-mark" aria-hidden="true">★</span><span><b>{gained ? "You gained" : "Belt perk"}</b> {stop.perk}</span></p>}
    {stop.unlock && <p className="is-unlock"><span className="belt-payout-mark" aria-hidden="true">✦</span><span><b>{gained ? `${fighter} unlocked` : `${fighter} unlocks`}{stop.unlock.name ? ` ${stop.unlock.name}` : ""}</b> {stop.unlock.text}</span></p>}
  </div>;
}

export function AscendDesk({ game, view, legal, onView, onAct, onInspect, onClose, onFinish }: { game: EngineGame; view: DeskView; legal: EngineAction[]; onView: (view: DeskView) => void; onAct: (action: EngineAction) => void; onInspect: (card: MatCard) => void; onClose: () => void; onFinish: (() => void) | null }) {
  const { me: HUMAN } = useSeats();
  useBackCloses("mat-desk", true, onClose);
  const human = game.players[HUMAN];
  const promote = legal.find((action) => action.type === "promote");
  const recover = legal.find((action) => action.type === "recover-training-stripe");
  const live = game.activePlayer === HUMAN && game.phase === "Ascend";
  const req = beltRequirements(game, human);
  const stripes = stripeStatus(game, human, Boolean(recover));
  const affordable = legal.filter((action) => action.type === "purchase").length;
  const [confirmFinish, setConfirmFinish] = useState(false);
  const stations = ASCEND_STATIONS;
  const stationIndex = stations.indexOf(view);
  const following = stations[stationIndex + 1];
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const releaseEscape = openEscapeLayer(onClose);
    return () => { releaseEscape(); previous?.focus?.(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useSheetTabTrap(dialogRef);
  useEffect(() => { if (!promote) setConfirmFinish(false); }, [promote]);
  const stationNote = (station: DeskView) => station === "market" ? (affordable ? `${affordable} in reach` : "none in reach") : req.ready ? "Promote now!" : recover ? "heal ready" : req.checkUsed ? "check used" : req.xp.met && req.exam?.done ? "ready" : "requirements";
  const finish = () => { if (promote) setConfirmFinish(true); else onFinish?.(); };
  return <div className="ascend-desk-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section ref={dialogRef} tabIndex={-1} className={`ascend-desk paper-stack ${live ? "ascend-desk--functional" : ""}`} role="dialog" aria-modal="true" aria-labelledby="ascend-desk-title">
      <header className="ascend-desk-header">
        <div><span className="eyebrow">{live ? `Upgrade (Ascend) · step ${stationIndex + 1} of ${stations.length}` : "Reference desk · inspection only"}</span><h2 id="ascend-desk-title">{STATION_TITLE[view]}</h2><p>{live ? stationCoach(view, following, req, affordable, recover ? stripes.healHp : null) : "Inspect this station without advancing the turn."}</p></div>
        <div className="ascend-desk-balance"><span>Available Focus</span><b>{human.focus}</b><small>{affordable} of {game.market.length} Market cards in reach</small></div>
        <button className="modal-close" onClick={onClose} aria-label="Close the Upgrade desk">×</button>
      </header>
      <nav className="ascend-desk-stations" aria-label="Ascend steps">{stations.map((station, index) => <button type="button" key={station} data-tour={`desk-tab-${station}`} className={`button ${view === station ? "primary" : "ghost"}${station === "belt" && req.ready ? " is-ready" : ""}`} aria-current={view === station ? "step" : undefined} onClick={() => onView(station)}><b aria-hidden="true">{index + 1}</b><span>{STATION_NAME[station]}</span><small>{stationNote(station)}</small></button>)}</nav>
      <div className="ascend-desk-body">
        {live && !req.ready && recover && view !== "belt" && <div className="ascend-promo-banner" role="status"><span><b>Training Stripe ready.</b> Spend it to recover {stripes.healHp} HP ({human.hp}/{human.maxHp}).</span><button type="button" className="button primary" onClick={() => onView("belt")}>Open Belt Check →</button></div>}
        {live && req.ready && view !== "belt" && <div className="ascend-promo-banner" role="status"><span><b>Promotion ready.</b> You qualify for {req.next?.name} Belt{req.next?.rewardSummary ? `: ${req.next.rewardSummary}` : "."}{promotionComboReward(game) ? ` ${promotionComboReward(game)}.` : ""}</span><button type="button" className="button primary" onClick={() => onView("belt")}>Open Belt Check →</button></div>}
        {view === "market" && <section className="ascend-market" aria-label="Shared Market">
          <header><div><span className="eyebrow">{game.market.length} live records · full cards</span><h3>Choose with the text visible</h3></div><p>Each purchase is replaced by the top Market card.{durabilityOn(game.definition) && <><br /><span className="market-wear-note"><WearGlyph />Durability: Weapons and Armor cost their Wear price.</span></>}</p></header>
          <div className="ascend-market-grid">{game.market.map((card) => { const buy = legal.find((action) => action.type === "purchase" && action.cardId === card.instanceId); return <PlayCard key={card.instanceId} card={card} price={String(game.purchaseCost(human, card))} hint={buy ? "Buy" : undefined} disabled={!buy} onClick={buy ? () => onAct(buy) : undefined} onInspect={() => onInspect(card)} />; })}</div>
        </section>}
        {view === "belt" && <BeltCheck game={game} seat={human} req={req} live={live} promote={promote} recover={recover} onAct={onAct} />}
      </div>
      {onFinish && <footer className="ascend-desk-footer">
        {confirmFinish ? <div className="ascend-finish-confirm" role="alertdialog" aria-label="Finish without promoting?"><p><b>You can still promote to {req.next?.name} Belt.</b> Finish your turn anyway?</p><div className="ascend-guide-actions"><button type="button" className="button primary" autoFocus onClick={() => { onView("belt"); setConfirmFinish(false); }}>Go to Belt Check</button><button type="button" className="button ghost" onClick={onFinish}>Finish without promoting</button></div></div>
          : <div className="ascend-guide-actions">
            {promote && view !== "belt" && <button type="button" className="button primary is-ready" onClick={() => onView("belt")}>Promote to {req.next?.name} →</button>}
            {following && <button type="button" className={promote ? "button ghost" : "button primary"} onClick={() => onView(following)}>Next: {STATION_NAME[following]} →</button>}
            <button type="button" className={following || promote ? "button ghost" : "button primary"} data-tour="desk-finish" aria-label={END_TURN_WORDS} onClick={finish}>End turn</button>
          </div>}
      </footer>}
    </section>
  </div>;
}
