"use client";

import { Component, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import type { Edition } from "../play/editions";
import { FieldDataPanel } from "./field-data";
import { fieldEntry } from "./field-data-files.ts";
import { PageTabs, type PageTab } from "../ui/page-tabs";
import { useShellHold } from "../shell/shell-busy-hooks";
import { LAYER, TopLayer } from "../shell/top-layer";

type CardEntry = {
  id: string;
  name: string;
  cardType: string;
  subtype: string;
  category?: string | null;
  catalogId: string;
  catalogOrder: number;
  deck: string;
  lineage?: string | null;
  availability?: string | null;
  fpCost?: string | number | null;
  chiCost?: string | number | null;
  focusValue?: string | number | null;
  zone?: string | null;
  timing?: string | null;
  rulesText?: string | null;
  flavorText?: string | null;
  tags: string[];
  buildPaths: string[];
  stats: Record<string, string | number>;
  image?: string | null;
  sourceSheet: string;
  sourceRulesVersion?: string | null;
  details: Record<string, string | number>;
};

type StructuredCondition = {
  kind?: string;
  operator?: string;
  value?: unknown;
  [key: string]: unknown;
};

type StructuredEffect = {
  id?: string;
  trigger?: string;
  target?: string;
  amount?: string | number;
  value?: unknown;
  duration?: string;
  action?: string;
  effect?: string;
  resolver?: string;
  conditions?: StructuredCondition[];
  [key: string]: unknown;
};

export type CardEffectEntry = { name?: string; effects?: StructuredEffect[] };

type CardInspectorProps = {
  card: CardEntry;
  imageUrl: string;
  effectEntry?: CardEffectEntry;
  effectRevision?: string;
  saved: boolean;
  positionLabel?: string;
  previousName?: string;
  nextName?: string;
  previousDisabled?: boolean;
  nextDisabled?: boolean;
  onToggleSaved: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  onClose: () => void;
  /** Flip the printed card in when the Dossier opens or pages. Off for game tables. */
  reveal?: boolean;
  /** Host-supplied panels: where the card comes from, cards to read next, and an overlay on the printed card. */
  provenance?: ReactNode;
  related?: ReactNode;
  stageOverlay?: ReactNode;
  /** Drawn instead of the card image: a Second Printing card's digital face. */
  face?: ReactNode;
  /** Where the Technique Breakdown's programs come from (shown under it). The host passes the card's own programs
   * (`effectEntry`): there is no lookup by catalog ID, because an ID can name another card in an older catalog. */
  effectSource?: string;
  /** Show the bots' field data for this card when the simulations filed it. */
  fieldData?: boolean;
  /** The card's printing, written on the Dossier (data-edition) so a host can link it: catalog IDs repeat across printings. */
  edition?: Edition;
};

type InspectorPaging = { onPrevious?: () => void; onNext?: () => void; previousDisabled?: boolean; nextDisabled?: boolean };

function useInspectorDialog(onClose: () => void, paging: InspectorPaging = {}) {
  useShellHold("modal");
  const dialogRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  const pagingRef = useRef(paging);
  pagingRef.current = paging;
  onCloseRef.current = onClose;

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const bodyOverflow = document.body.style.overflow;
    const bodyPaddingRight = document.body.style.paddingRight;
    const scrollbarGap = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    document.body.style.overflow = "hidden";
    if (scrollbarGap) {
      const currentPadding = Number.parseFloat(window.getComputedStyle(document.body).paddingRight) || 0;
      document.body.style.paddingRight = `${currentPadding + scrollbarGap}px`;
    }
    const firstControl = dialogRef.current?.querySelector<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])");
    (firstControl ?? dialogRef.current)?.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && !event.altKey && !event.ctrlKey && !event.metaKey) {
        if (event.defaultPrevented) return; // the section tabs already moved between sections
        const target = event.target as HTMLElement | null;
        if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
        const { onPrevious, onNext, previousDisabled, nextDisabled } = pagingRef.current;
        const step = event.key === "ArrowLeft" ? (!previousDisabled ? onPrevious : undefined) : (!nextDisabled ? onNext : undefined);
        if (step) {
          event.preventDefault();
          step();
        }
        return;
      }
      if (event.key !== "Tab") return;
      const controls = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])") ?? [])
        .filter((element) => element.getAttribute("aria-hidden") !== "true" && element.tabIndex >= 0); // not the unchosen section tabs
      if (!controls.length) { event.preventDefault(); dialogRef.current?.focus(); return; }
      const first = controls[0];
      const last = controls[controls.length - 1];
      // Wrap when no control lies further on in the direction of travel. Focus can rest on something outside the Tab
      // order (the section page after a turn), so "is it the first or the last control" is not enough.
      const active = document.activeElement;
      const follows = (from: Node, to: Node) => Boolean(from.compareDocumentPosition(to) & Node.DOCUMENT_POSITION_FOLLOWING);
      const wraps = !active || !dialogRef.current?.contains(active) || (event.shiftKey ? !follows(first, active) : !follows(active, last));
      if (wraps) { event.preventDefault(); (event.shiftKey ? last : first).focus(); }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = bodyOverflow;
      document.body.style.paddingRight = bodyPaddingRight;
      if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true });
    };
  }, []);

  return dialogRef;
}

const TRIGGER_LABELS: Record<string, string> = {
  passive: "Always active",
  onAttackDeclared: "Attack declared",
  onDefenseDeclared: "Defense declared",
  onHit: "On hit",
  onBlock: "On block",
  onPlay: "When played",
  onPurchase: "When purchased",
  onEquip: "When equipped",
  onExhaust: "When exhausted",
  onReady: "When readied",
  onTurnStart: "Start of turn",
  onTurnEnd: "End of turn",
  onRoundStart: "Start of round",
  onRoundEnd: "End of round",
  onAscend: "During Ascend",
  onHide: "During Hide",
};

const TARGET_LABELS: Record<string, string> = {
  source: "This card",
  self: "Your fighter",
  owner: "Card owner",
  opponent: "Opponent",
  target: "Chosen target",
  "chosen-equipment": "Chosen Equipment",
  "active-fighter": "Active fighter",
  "opposing-fighter": "Opposing fighter",
};

const DURATION_LABELS: Record<string, string> = {
  immediate: "Immediate",
  endOfTurn: "Until end of turn",
  endOfRound: "Until end of round",
  nextAttack: "Next Attack",
  nextDefense: "Next Defense",
  whileEquipped: "While equipped",
  permanent: "Permanent",
};

const ACTION_LABELS: Record<string, string> = {
  chooseZone: "Choose zone",
  modifyAttackPower: "Attack Power",
  modifyGuard: "Guard",
  draw: "Draw cards",
  discard: "Discard",
  gainFocus: "Gain Focus",
  gainXP: "Gain XP",
  heal: "Heal",
  damage: "Damage",
  piercing: "Piercing",
  ready: "Ready",
  exhaust: "Exhaust",
  move: "Move",
};

const splitWords = (value: string) => value
  .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
  .replace(/[._/-]+/g, " ")
  .replace(/\s+/g, " ")
  .trim();

const sentenceCase = (value: string) => {
  const words = splitWords(value);
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "";
};

const displayUnknown = (value: unknown): string => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map(displayUnknown).join(", ");
  if (typeof value === "object") return Object.entries(value as Record<string, unknown>)
    .map(([key, entry]) => `${sentenceCase(key)}: ${displayUnknown(entry)}`)
    .join("; ");
  return String(value);
};

const signedAmount = (amount: string | number | undefined) => {
  if (amount === undefined || amount === null || amount === "") return "";
  if (typeof amount === "number") return amount > 0 ? `+${amount}` : String(amount);
  const numeric = Number(amount);
  if (Number.isFinite(numeric)) return numeric > 0 ? `+${numeric}` : String(numeric);
  return String(amount);
};

const effectActionLabel = (effect: StructuredEffect) => {
  if (effect.action && ACTION_LABELS[effect.action]) return ACTION_LABELS[effect.action];
  if (effect.action) return sentenceCase(effect.action);
  if (effect.effect) {
    const last = effect.effect.split(".").at(-1) ?? effect.effect;
    return ACTION_LABELS[last] ?? sentenceCase(last);
  }
  return "Effect";
};

const effectSummary = (effect: StructuredEffect) => {
  // A status effect names its status ("Apply Scorch +1"), as the printed card does.
  const status = typeof (effect as { status?: unknown }).status === "string" ? (effect as { status: string }).status : "";
  const action = status ? effectActionLabel(effect).replace(/\bStatus\b/, status) : effectActionLabel(effect);
  const amount = signedAmount(effect.amount);
  if (amount) return `${action} ${amount}`;
  if (effect.value !== undefined) return `${action}: ${displayUnknown(effect.value)}`;
  return action;
};

const conditionLabel = (condition: StructuredCondition) => {
  const kind = condition.kind ? sentenceCase(condition.kind) : "Condition";
  const value = condition.value;
  if (value === true) return kind;
  if (value === false) return `Not ${kind.toLocaleLowerCase()}`;
  if (value !== undefined) {
    const operator = condition.operator === "gte" ? "at least" : condition.operator === "lte" ? "at most" : condition.operator === "neq" ? "not" : condition.operator === "eq" || !condition.operator ? "" : sentenceCase(condition.operator);
    return [kind, operator, displayUnknown(value)].filter(Boolean).join(" ");
  }
  const extras = Object.entries(condition).filter(([key]) => key !== "kind" && key !== "operator");
  return extras.length ? `${kind}: ${extras.map(([key, entry]) => `${sentenceCase(key)} ${displayUnknown(entry)}`).join(", ")}` : kind;
};

const triggerLabel = (trigger?: string) => trigger ? TRIGGER_LABELS[trigger] ?? sentenceCase(trigger) : "Effect";
const targetLabel = (target?: string) => target ? TARGET_LABELS[target] ?? sentenceCase(target) : "—";
const durationLabel = (duration?: string) => duration ? DURATION_LABELS[duration] ?? sentenceCase(duration) : "Immediate";
const valueLabel = (value: string | number | null | undefined) => value === null || value === undefined || value === "" ? "—" : String(value);

/** A choice's options, by label, when the effect offers one ("choose one"). */
const choiceLabels = (effect: StructuredEffect) => Array.isArray((effect as { options?: unknown }).options) ? ((effect as { options: { label?: string }[] }).options).map((option) => option.label).filter((label): label is string => Boolean(label)) : [];

function StructuredEffectBreakdown({ entry, revision, source }: { entry?: CardEffectEntry; revision?: string; source?: string }) {
  const effects = entry?.effects ?? [];
  return <section className="card-inspector-effects" aria-labelledby="card-inspector-effects-title">
    <div className="card-inspector-section-heading">
      <div><span className="eyebrow">Engine interpretation</span><h3 id="card-inspector-effects-title">Technique Breakdown</h3></div>
      <span className={`structured-status${effects.length ? " is-structured" : ""}`}>{effects.length ? `${effects.length} structured effect${effects.length === 1 ? "" : "s"}` : "No structured effect"}</span>
    </div>
    {effects.length ? <div className="structured-effect-list">{effects.map((effect, index) => <article className="structured-effect" key={effect.id ?? `${effect.trigger}-${index}`}>
      <header><span>{triggerLabel(effect.trigger)}</span><strong>{effectSummary(effect)}</strong></header>
      <dl>
        <div><dt>Target</dt><dd>{targetLabel(effect.target)}</dd></div>
        <div><dt>Duration</dt><dd>{durationLabel(effect.duration)}</dd></div>
        {choiceLabels(effect).length > 0 && <div className="effect-conditions"><dt>Choose one</dt><dd>{choiceLabels(effect).map((label) => <span key={label}>{label}</span>)}</dd></div>}
        {effect.conditions?.length ? <div className="effect-conditions"><dt>Only if</dt><dd>{effect.conditions.map((condition, conditionIndex) => <span key={`${condition.kind}-${conditionIndex}`}>{conditionLabel(condition)}</span>)}</dd></div> : null}
      </dl>
    </article>)}</div> : <p className="structured-empty">This card has no executable effect entry in the current generated registry. Printed rules text remains authoritative.</p>}
    {source && <p className="structured-source">Generated from <code>{source}</code>{revision ? ` · ${revision}` : ""}. Printed card text remains the player-facing authority.</p>}
  </section>;
}

function DesignNotes({ card, entry }: { card: CardEntry; entry?: CardEffectEntry }) {
  const designPurpose = card.details?.["Design Purpose"];
  const playtestFocus = card.details?.["Playtest Focus"];
  const effects = entry?.effects ?? [];
  return <details className="card-inspector-design-notes">
    <summary>Design &amp; registry notes <span aria-hidden="true">+</span></summary>
    <div className="design-note-grid">
      {designPurpose && <div><span>Design purpose</span><p>{String(designPurpose)}</p></div>}
      {playtestFocus && <div><span>Playtest focus</span><p>{String(playtestFocus)}</p></div>}
      <div><span>Source</span><p>{card.sourceSheet}{card.sourceRulesVersion ? ` · ${card.sourceRulesVersion}` : ""}</p></div>
      <div><span>Availability</span><p>{card.availability ?? "—"}</p></div>
    </div>
    {effects.length ? <div className="registry-note-list">{effects.map((effect, index) => <div key={effect.id ?? index}><b>{effect.id ?? `Effect ${index + 1}`}</b><code>{effect.effect ?? "No canonical effect id"}</code>{effect.resolver && <code>{effect.resolver}</code>}</div>)}</div> : null}
  </details>;
}

type CardInspectorBoundaryProps = {
  children: ReactNode;
  onClose: () => void;
};

type CardInspectorBoundaryState = {
  failed: boolean;
};

class CardInspectorErrorBoundary extends Component<CardInspectorBoundaryProps, CardInspectorBoundaryState> {
  state: CardInspectorBoundaryState = { failed: false };

  static getDerivedStateFromError(): CardInspectorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Dojo Dossier failed to render", error, info);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <CardInspectorErrorDialog onClose={this.props.onClose} />;
  }
}

function CardInspectorErrorDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useInspectorDialog(onClose);
  return <TopLayer rank={LAYER.sheet}><div className="universal-card-inspector-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <article ref={dialogRef} className="universal-card-inspector" role="alertdialog" aria-modal="true" aria-labelledby="universal-card-inspector-error-title" tabIndex={-1}>
        <button className="card-inspector-close" type="button" onClick={onClose} aria-label="Close card inspector">×</button>
        <section className="card-inspector-details">
          <header className="card-inspector-title-block">
            <span className="eyebrow">Dojo Dossier recovery</span>
            <h2 id="universal-card-inspector-error-title">The filing cabinet jammed.</h2>
            <p className="card-inspector-flavor">This card could not be rendered, but the rest of the dojo is still standing.</p>
          </header>
          <aside className="card-inspector-rules"><span>Recovery</span><p>Close this Dossier and try the card again. The failure has been contained so it cannot blank the entire Playtest.</p></aside>
          <button type="button" className="button primary" onClick={onClose}>Return to the dojo</button>
        </section>
      </article>
    </div></TopLayer>;
}

/** The Dossier's sections, one page each (app/ui/page-tabs.tsx); the title, badges and provenance stay above them. */
type InspectorSection = "rules" | "breakdown" | "field-data" | "more";
const SECTIONS: PageTab<InspectorSection>[] = [
  { id: "rules", label: "Rules" },
  { id: "breakdown", label: "Breakdown" },
  { id: "field-data", label: "Field data" },
  { id: "more", label: "More" },
];

/** The section on show: kept while paging from card to card, so two cards' breakdowns can be compared. */
function useInspectorSection(fieldData: boolean) {
  const sections = fieldData ? SECTIONS : SECTIONS.filter((section) => section.id !== "field-data");
  const [chosen, setChosen] = useState<InspectorSection>("rules");
  const shown = sections.some((section) => section.id === chosen) ? chosen : sections[0].id;
  return { sections, shown, choose: setChosen };
}

/**
 * A Gold Star refinement on the copy being read (a refined copy at the table: engine/seat-upgrades.mjs refineInstance):
 * "Improved with a Gold Star: Attack Power 2 → 3 on this copy." Nothing for any other card.
 */
function RefinedNote({ card }: { card: CardEntry }) {
  const refined = (card as { refined?: { stat: string; amount: number } }).refined;
  if (!refined) return null;
  const now = Number(card.stats?.[refined.stat]);
  const change = Number.isFinite(now) ? ` ${refined.stat} ${now - refined.amount} → ${now}` : ` +${refined.amount} ${refined.stat}`;
  return <p className="card-inspector-refined" role="note"><span aria-hidden="true">★ </span><b>Improved with a Gold Star:</b>{change} on this copy. Only the player who improved it gets the bonus.</p>;
}

/** A FILED stamp sits on saved cards; it slams down only when the card is saved while you watch. */
function useFiledStamp(cardId: string, saved: boolean) {
  const previous = useRef({ cardId, saved });
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    const justFiled = previous.current.cardId === cardId && !previous.current.saved && saved;
    previous.current = { cardId, saved };
    setFresh(justFiled);
  }, [cardId, saved]);
  return fresh;
}

function CardInspectorContent({
  card,
  imageUrl,
  effectEntry,
  effectRevision,
  saved,
  positionLabel,
  previousName,
  nextName,
  previousDisabled = true,
  nextDisabled = true,
  onToggleSaved,
  onPrevious,
  onNext,
  onClose,
  reveal = false,
  provenance,
  related,
  stageOverlay,
  face,
  effectSource,
  fieldData = true,
  edition,
}: CardInspectorProps) {
  const dialogRef = useInspectorDialog(onClose, { onPrevious, onNext, previousDisabled, nextDisabled });
  const freshlyFiled = useFiledStamp(card.catalogId, saved);
  const section = useInspectorSection(fieldData && Boolean(fieldEntry(card.catalogId)));
  const statPairs = Object.entries(card.stats ?? {});
  const tags = Array.isArray(card.tags) ? card.tags : [];
  const buildPaths = Array.isArray(card.buildPaths) ? card.buildPaths : [];
  const primaryFacts = [
    card.fpCost !== null && card.fpCost !== undefined ? ["Focus Cost", valueLabel(card.fpCost)] : null,
    card.focusValue !== null && card.focusValue !== undefined ? ["Focus", valueLabel(card.focusValue)] : null,
    card.chiCost !== null && card.chiCost !== undefined ? ["Chi", valueLabel(card.chiCost)] : null,
    card.zone ? ["Zone", card.zone] : null,
    card.timing ? ["Timing", card.timing] : null,
  ].filter((entry): entry is string[] => Boolean(entry));

  const hint = <p>Use the star to {saved ? "remove this card from" : "save this card to"} your Dojo Binder.</p>;
  const star = <button type="button" className={`card-inspector-star${saved ? " is-saved" : ""}`} aria-pressed={saved} aria-label={saved ? `Remove ${card.name} from Dojo Binder` : `Add ${card.name} to Dojo Binder`} title={saved ? "Remove from Dojo Binder" : "Add to Dojo Binder"} onClick={onToggleSaved}>{saved ? "★" : "☆"}</button>;
  return <TopLayer rank={LAYER.sheet}><div className="universal-card-inspector-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <article ref={dialogRef} className="universal-card-inspector" role="dialog" aria-modal="true" aria-labelledby="universal-card-inspector-title" tabIndex={-1} data-edition={edition}>
      <button className="card-inspector-close" type="button" onClick={onClose} aria-label="Close card inspector">×</button>
      <nav className="card-inspector-nav" aria-label="Browse cards">
        <button type="button" onClick={onPrevious} disabled={previousDisabled} aria-label={previousDisabled ? "No previous card" : `Previous card: ${previousName}`}><span aria-hidden="true">←</span><span><small>Previous</small><b>{previousDisabled ? "First card" : previousName}</b></span></button>
        <span>{positionLabel || card.catalogId}</span>
        <button type="button" onClick={onNext} disabled={nextDisabled} aria-label={nextDisabled ? "No next card" : `Next card: ${nextName}`}><span><small>Next</small><b>{nextDisabled ? "Last card" : nextName}</b></span><span aria-hidden="true">→</span></button>
      </nav>

      <div className="card-inspector-layout">
        <section className="card-inspector-card-stage" aria-label={`${card.name} card image`}>
          <div className="card-inspector-card-wrap">
            <span className={`card-inspector-print${reveal ? " is-revealing" : ""}`} key={reveal ? card.catalogId : undefined}>
              {face ?? <img src={imageUrl} alt={card.name} decoding="async" />}
              {saved && <span className={`card-inspector-filed${freshlyFiled ? " is-fresh" : ""}`} aria-hidden="true">Filed<small>Dojo Binder</small></span>}
            </span>
            {stageOverlay}
            {!face && star}
          </div>
          {/* A digital face keeps its price tag and badge clear: its star sits beside the card, not on it. */}
          {face ? <div className="card-inspector-save-row">{star}{hint}</div> : hint}
        </section>

        <section className="card-inspector-details">
          <header className="card-inspector-title-block">
            <span className="eyebrow">{card.catalogId} · {card.cardType} · {card.subtype}</span>
            <h2 id="universal-card-inspector-title">{card.name}</h2>
            {card.flavorText && <p className="card-inspector-flavor">{card.flavorText}</p>}
          </header>

          <div className="card-inspector-badges"><span>{card.deck}</span>{card.lineage && <span>{card.lineage}</span>}{card.category && <span>{card.category}</span>}</div>
          {provenance}
          <RefinedNote card={card} />

          <PageTabs id="card-inspector-section" label={`${card.name}: sections`} className="card-inspector-pages" tabs={section.sections} value={section.shown} onChange={section.choose}>
            {section.shown === "rules" && <>
              {(primaryFacts.length > 0 || statPairs.length > 0) && <section className="card-inspector-facts" aria-label="Card statistics">
                {primaryFacts.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}
                {statPairs.map(([label, value]) => <div key={label}><span>{sentenceCase(label)}</span><strong>{value}</strong></div>)}
              </section>}
              {card.rulesText && <aside className="card-inspector-rules"><span>Printed rules text</span><p>{card.rulesText}</p></aside>}
              {(tags.length > 0 || buildPaths.length > 0) && <section className="card-inspector-taxonomy">
                {tags.length > 0 && <div><span>Tags</span><p>{tags.map((tag) => <b key={tag}>{tag}</b>)}</p></div>}
                {buildPaths.length > 0 && <div><span>Build paths</span><p>{buildPaths.map((path) => <b key={path}>{path}</b>)}</p></div>}
              </section>}
            </>}
            {section.shown === "breakdown" && <StructuredEffectBreakdown entry={effectEntry} revision={effectRevision} source={effectSource} />}
            {section.shown === "field-data" && <FieldDataPanel catalogId={card.catalogId} />}
            {section.shown === "more" && <>
              {related}
              <DesignNotes card={card} entry={effectEntry} />
            </>}
          </PageTabs>
        </section>
      </div>
    </article>
  </div></TopLayer>;
}

export function CardInspector(props: CardInspectorProps) {
  return <CardInspectorErrorBoundary onClose={props.onClose}><CardInspectorContent {...props} /></CardInspectorErrorBoundary>;
}

