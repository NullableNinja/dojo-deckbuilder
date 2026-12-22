// The Field Agent ID card: the user menu (docs/design/nav-shell/plan.md, M5). The badge at the top right opens it as a
// modal dialog (focus kept inside, Escape closes, focus back on the badge). Its front has the agent's identity with
// the account state stamped on the photo, the Clearance Level and the next unlock, the account strip, Settings ·
// Packs · Saves one tap away, and Lighting (Device / Light / Dark). On a phone it rises as a bottom sheet with a drag handle
// (design study W2-06); wider screens keep it dropping from the badge.
//
// Three designs exist (A, B, C). The content is one model (app/platform/agent-card-model.ts) and the design is one renderer
// per variant in FRONTS, so a pick is a one-line change of CARD_VARIANT. The owner picked C (Dec 12). The card flips:
// its back is the Badge Office (sign-in and the account, app/career/badge-office-view.tsx), under a mini photo whose stamp
// changes as the player goes. Only the face in view is drawn, so the hidden one is never in the tab order; under
// reduced motion the faces swap without the turn.
import { AgentAvatar } from "./agent-avatar";
import { lazy, Suspense, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { formatDiscriminator, discriminatorFor } from "./agent-name";
import type { AgentIdentity } from "./agent-identity";
import { accountStrip, LIGHTING_CHOICES, packsButton, photoStamp, type CardVariant } from "./agent-card-model";
import type { BadgeAccount } from "./agent-badge";
import type { CareerState } from "../career/career";
import type { CareerSummary } from "../career/career-summary";
import type { CloudState } from "./cloud-runtime";
import { trapTab } from "../ui/focus-trap";
import { useSheetDrag } from "../ui/sheet-drag";
import { LevelMeter } from "../career/level-meter";
import { useModalDialog } from "../ui/modal-dialog";
import { ShellIcon } from "../shell/shell-icons";
import type { ThemeChoice } from "./user-preferences";
import type { RivalryStamp } from "../home/rivalry";
import { useWonSeasons } from "./use-won-seasons.ts";
import { payStubOn } from "../career/pay-stub.ts";
import { PayStubFold } from "./pay-stub-fold";
import { askToKeepStorage, backupDue, notePlayDays, quietBackupBadge } from "./save-safety.ts";
import { localDayNumber } from "../today/local-day.ts";
import { markWhatsNewSeen, whatsNewUnseen } from "./whats-new.ts";
import "../ui/task-dot.css";
import "./agent-card.css";

// The What's new sheet loads when its row is pressed; it is drawn beside the card's <dialog>, not in it, so the sheet's
// Escape, Tab and close stay its own and never reach the card's handlers through React's tree.
const WhatsNewSheet = lazy(() => import("./whats-new-sheet"));

type AgentCardProps = {
  open: boolean;
  variant: CardVariant;
  agent: AgentIdentity;
  avatarSrc: string;
  /** The player's own picture (app/platform/avatar-picture.ts), or null for the built-in avatar. */
  pictureSrc?: string | null;
  quip?: string;
  summary: CareerSummary | null;
  /** The career itself, for the shared Clearance meter (app/career/level-meter.tsx): Merit toward the level, the rest Spare Merit. */
  career: CareerState | null;
  /** The worn title (Wardrobe), or null for the plain "Field Agent". */
  title?: string | null;
  /** The Founder's title and frame (an entitlement on the account, app/platform/account-identity.ts) dress the card itself. */
  founderTitle?: boolean;
  founderFrame?: boolean;
  /** Opens the Wardrobe (#collection/wardrobe); left out while the Collection is closed. */
  onWardrobe?: () => void;
  /** Packs live in the Collection: while it is closed the card shows no Packs button at all. */
  packsOpen: boolean;
  account: BadgeAccount;
  cloudState: CloudState;
  lastSynced: string | null;
  themeChoice: ThemeChoice;
  onThemeChoice: (choice: ThemeChoice) => void;
  onSettings: () => void;
  onPacks: () => void;
  onSaves: () => void;
  onAccount: (to: "sign-in" | "account") => void;
  onClose: () => void;
  /** The change-name form (app/platform/agent-name-form.tsx): roll a new handle or file your own. */
  nameForm?: ReactNode;
  /** More of the Field Agent's own things: the Timesheet, Before you go, While you were out (decision 263). */
  extras?: ReactNode;
  /** Which face is up, and the back's content (the Badge Office) with the word stamped on its mini photo. */
  face: "front" | "back";
  back: ReactNode;
  backStamp: string;
  onFront: () => void;
};

export function AgentCard(props: AgentCardProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useModalDialog(ref, props.open);
  const wonSeasons = useWonSeasons(props.open);
  // Once a career has filed its first match (Orientation Day, or any other), ask the browser once to keep the save.
  const filedOnce = Boolean(props.career?.receipts.length);
  useEffect(() => { if (filedOnce) void askToKeepStorage(); }, [filedOnce]);
  // The days of play since the last backup are kept as results arrive: the career keeps only its latest 100 receipts.
  const lastFiled = props.career?.receipts.at(-1)?.at ?? null;
  useEffect(() => { if (props.career) notePlayDays(props.career.receipts); }, [lastFiled]); // eslint-disable-line react-hooks/exhaustive-deps
  // The card opens on its title, so a screen reader hears whose card it is and Tab moves through it from the top.
  useEffect(() => { if (props.open && props.face === "front") window.requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true })); }, [props.open, props.face]);
  const Front = FRONTS[props.variant] ?? FRONTS.c;
  const handle = useSheetDrag(ref, props.onClose);
  const whatsNew = useWhatsNew();
  return <><dialog ref={ref} id="agent-card" className={`agent-card agent-card--${props.variant}${props.founderFrame ? " is-founder" : ""}`} aria-labelledby={props.face === "front" ? "agent-card-title" : "office-title"}
    onClose={props.onClose} onCancel={(event) => { event.preventDefault(); props.onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) props.onClose(); }} onKeyDown={(event) => trapTab(event, ref.current)}>
    {props.open && <>
      <span className="agent-card-clip" aria-hidden="true" />
      {/* On a phone the card is a bottom sheet (W2-06): drag its handle down, or tap it, to close. The × is the same action for
          the keyboard and screen readers, so the handle is a pointer target only (out of the tab order and the reading order). */}
      <button type="button" className="agent-card-handle" tabIndex={-1} aria-hidden="true" {...handle}><i /></button>
      <button type="button" className="agent-card-close" onClick={props.onClose} aria-label="Close your ID card"><ShellIcon name="close" size={18} /></button>
      {props.face === "front"
        ? <section key="front" className="agent-card-face is-front"><Front {...props} titleRef={titleRef} wonSeasons={wonSeasons} whatsNew={whatsNew} /></section>
        : <section key="back" className="agent-card-face is-back" aria-labelledby="office-title">
          <div className="agent-card-band" aria-hidden="true"><span>Back of badge · Badge Office</span></div>
          <div className="agent-card-backhead">
            <button type="button" className="office-quiet" onClick={props.onFront}><span aria-hidden="true">↺</span> Front of card</button>
            <span className="agent-card-mini" aria-hidden="true"><AgentAvatar fallback={props.avatarSrc} picture={props.pictureSrc} /><span className="agent-card-stamp">{props.backStamp}</span></span>
          </div>
          <div className="badge-office">{props.back}</div>
        </section>}
    </>}
  </dialog>
  {props.open && whatsNew.open && <Suspense fallback={null}><WhatsNewSheet open onClose={whatsNew.close} onLeave={() => { whatsNew.close(); props.onClose(); }} /></Suspense>}
  </>;
}

/** The What's new row's state: its unseen dot (this save has not opened the newest entry) and whether the sheet is open. */
function useWhatsNew() {
  const [unseen, setUnseen] = useState(() => whatsNewUnseen());
  const [open, setOpen] = useState(false);
  const show = () => { markWhatsNewSeen(); setUnseen(false); setOpen(true); };
  return { unseen, open, show, close: () => setOpen(false) };
}
type WhatsNew = ReturnType<typeof useWhatsNew>;

/** The one door to What's new: a card row, with a dot (and its words for screen readers) until the sheet is opened. */
function WhatsNewRow({ whatsNew }: { whatsNew: WhatsNew }) {
  return <button type="button" className="agent-card-link agent-card-whats-new" aria-haspopup="dialog" onClick={whatsNew.show}>
    What's new{whatsNew.unseen && <span className="task-dot task-dot--inline"><span aria-hidden="true" className="task-dot-mark" /><span className="sr-only"> (new changes)</span></span>}
    <small>Today's changes, in plain words</small> <span aria-hidden="true">›</span>
  </button>;
}

type FrontProps = AgentCardProps & { titleRef: React.RefObject<HTMLHeadingElement | null>; wonSeasons: readonly RivalryStamp[]; whatsNew: WhatsNew };

/** C: Thumb Tabs' face (the stamp on the photo, the next unlock) on Case File's object (clip slot, number, barcode). */
function FrontC(props: FrontProps) {
  const { agent, summary } = props;
  const stamp = photoStamp(props.account, props.cloudState);
  return <>
    <i className="agent-card-tape" aria-hidden="true" />
    <div className="agent-card-band" aria-hidden="true"><span>Dept. of Competitive Safety · Field Agent</span></div>
    <div className="agent-card-id">
      <div className="agent-card-photo"><AgentAvatar fallback={props.avatarSrc} picture={props.pictureSrc} /><span className={`agent-card-stamp agent-card-stamp--${stamp.kind}`}>{stamp.word}</span></div>
      <div className="agent-card-copy">
        <h2 id="agent-card-title" ref={props.titleRef} tabIndex={-1}>{agent.displayName}</h2>
        <span className="agent-card-no">Agent #{formatDiscriminator(discriminatorFor(agent.agentSeed))}</span>
        <span className="agent-card-look">
          {props.title && <span className={`agent-card-title-plate${props.founderTitle ? " is-founder" : ""}`}>{props.founderTitle && <i aria-hidden="true">★</i>}{props.title}</span>}
          {/* The Wardrobe, one tap from your title and photo (the owner, Dec 12: "it's buried"); only once the Collection is open. */}
          {props.onWardrobe && <button type="button" className="agent-card-wardrobe" onClick={props.onWardrobe}>Wardrobe <span aria-hidden="true">›</span></button>}
        </span>
        {summary && <p>Clearance Level <b>{summary.level}</b> · {summary.diploma}</p>}
        <WonSeasonStamp won={props.wonSeasons} />
      </div>
    </div>
    {/* W2-06: who you are, then where you go (Settings · Packs · Saves), then how far to the next level. */}
    <QuickRow {...props} />
    {/* The simple meter: "265 / 450 Merit to Level 3", the bar, the next reward. Spare Merit is in the Merit slip. */}
    {summary && props.career && <LevelMeter state={props.career} simple />}
    {/* Case study proposal 10: what you hold and what each is for, one line each (off until the owner approves the names). */}
    {payStubOn() && props.career && <PayStubFold career={props.career} />}
    <AccountStripButton {...props} />
    {props.nameForm && <details className="agent-card-rename"><summary>Change your name</summary>{props.nameForm}</details>}
    <div className="agent-card-extras"><WhatsNewRow whatsNew={props.whatsNew} />{props.extras}</div>
    <Lighting choice={props.themeChoice} onChoice={props.onThemeChoice} />
    <i className="agent-card-barcode" aria-hidden="true" />
  </>;
}

/** The newest Department Rivalry season your side won, as a stamp; nothing until you have won one. */
function WonSeasonStamp({ won }: { won: readonly RivalryStamp[] }) {
  const newest = won.at(-1);
  if (!newest) return null;
  const count = won.length > 1 ? ` · ${won.length} seasons` : "";
  return <p className="agent-card-rivalry"><span className="agent-card-rivalry-stamp" aria-hidden="true">Won</span><span>Department Rivalry won for <b>{newest.side}</b>{count}</span></p>;
}

/** Variants A and B render the same content; until the owner picks one of them, they show variant C. */
const FRONTS: Record<CardVariant, (props: FrontProps) => ReactNode> = { a: FrontC, b: FrontC, c: FrontC };

function AccountStripButton(props: FrontProps) {
  const strip = accountStrip(props.account, props.cloudState, props.lastSynced);
  const body = <><span className="agent-card-dot" aria-hidden="true" /><span className="agent-card-strip-copy"><b>{strip.title}</b><small>{strip.line}</small></span></>;
  if (!strip.goesTo) return <div className={`agent-card-strip agent-card-strip--${props.account}`}>{body}</div>;
  const goesTo = strip.goesTo;
  return <button type="button" className={`agent-card-strip agent-card-strip--${props.account}`} onClick={() => (goesTo === "saves" ? props.onSaves() : props.onAccount(goesTo))} aria-label={`${strip.title}: ${strip.line}. ${strip.action}`}>
    {body}<span className="agent-card-go">{strip.action} <span aria-hidden="true">›</span></span>
  </button>;
}

function QuickRow(props: FrontProps) {
  const packs = packsButton(props.summary?.tickets ?? 0, props.packsOpen);
  // No cloud copy (signed out, or no sign-in here) and 7+ days of play since the last backup: Saves wears "Back up".
  const today = localDayNumber();
  const remind = backupDue({ cloudCopy: props.account === "in" || props.account === "attention", receipts: props.career?.receipts ?? [], today });
  const openSaves = () => { if (remind) quietBackupBadge(today); props.onSaves(); };
  return <div className={`agent-card-quick${packs ? "" : " agent-card-quick--two"}`}>
    <button type="button" onClick={props.onSettings}><b>Settings</b><small>You · look · play</small></button>
    {packs && <button type="button" onClick={props.onPacks}><b>{packs.label}</b><small>{packs.note}</small></button>}
    <button type="button" className={remind ? "is-due" : undefined} onClick={openSaves}><b>Saves</b><small>File and code</small>{remind && <em className="agent-card-due">Back up</em>}</button>
  </div>;
}

/** Device / Light / Dark: a radio group (arrow keys move and choose), and "Device" keeps following the device. */
function Lighting({ choice, onChoice }: { choice: ThemeChoice; onChoice: (choice: ThemeChoice) => void }) {
  const labelId = useId();
  const move = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = LIGHTING_CHOICES[(index + step + LIGHTING_CHOICES.length) % LIGHTING_CHOICES.length];
    onChoice(next.id);
    (event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-choice="${next.id}"]`))?.focus();
  };
  return <div className="agent-card-lighting">
    <span id={labelId}>Lighting</span>
    <div role="radiogroup" aria-labelledby={labelId}>
      {LIGHTING_CHOICES.map((entry, index) => <button key={entry.id} type="button" role="radio" data-choice={entry.id} aria-checked={choice === entry.id} tabIndex={choice === entry.id ? 0 : -1} onClick={() => onChoice(entry.id)} onKeyDown={(event) => move(event, index)}>{entry.label}</button>)}
    </div>
  </div>;
}
