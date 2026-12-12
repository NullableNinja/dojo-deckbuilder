// The Card Forge's pose picker: the selected character's Pose button (its current pose's thumbnail and name) opens a
// sheet (a bottom sheet on phones, a modal on wider screens) with a search field, family chips and a grid of
// thumbnails. The grid is one Tab stop: arrow keys move through it, Home and End jump to its ends, Enter or Space picks,
// Escape closes, and focus returns to the Pose button. Thumbnails are small files: the first screen of them is fetched
// once a character is selected, the rest lazily as the grid scrolls. Which poses a search and a chip show is decided in app/forge/forge-pose-search.ts.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { DetailModal } from "../ui/detail-modal";
import { DEFAULT_POSE, POSE_FAMILIES, type CastMember, type CastPose } from "./forge-assets";
import { ALL_FAMILIES, familiesOf, gridStep, posesMatching, type FamilyFilter } from "./forge-pose-search";
import { RadioSegment } from "./forge-segment";

/** How many columns the grid lays out now (CSS decides: 3 across at 360 px, 4 at 430 px, more on wider screens). */
function columnsOf(grid: HTMLElement | null) {
  if (!grid) return 1;
  return getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length || 1;
}

type SheetProps = { member: CastMember; current: string; onPick: (pose: string) => void; onClose: () => void };

function PoseSheet({ member, current, onPick, onClose }: SheetProps) {
  const [query, setQuery] = useState("");
  const [family, setFamily] = useState<FamilyFilter>(ALL_FAMILIES);
  const families = useMemo(() => familiesOf(member.poses, POSE_FAMILIES), [member]);
  const shown = posesMatching(member.poses, POSE_FAMILIES, query, family);
  const [active, setActive] = useState(() => Math.max(0, shown.findIndex((pose) => pose.id === current)));
  const grid = useRef<HTMLDivElement>(null);
  const cells = useRef<(HTMLDivElement | null)[]>([]);
  const countId = useId();
  const at = Math.min(active, Math.max(0, shown.length - 1));

  // Opening lands on the current pose, so the arrow keys work at once and the picture in use is in view.
  useEffect(() => {
    const cell = cells.current[at];
    cell?.focus({ preventScroll: true });
    // The first pose is already in view: scrolling to it only pushed the sheet's close button off the top (mobile audit
    // collection-16). A later pose is brought into view.
    if (at > 0) cell?.scrollIntoView({ block: "nearest" });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const move = (index: number) => { setActive(index); cells.current[index]?.focus(); };
  const keys = (event: KeyboardEvent, index: number, pose: CastPose) => {
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onPick(pose.id); return; }
    const next = gridStep(index, event.key, shown.length, columnsOf(grid.current));
    if (next === null) return;
    event.preventDefault();
    move(next);
  };
  const filter = (next: FamilyFilter) => { setFamily(next); setActive(0); };
  const familyLabel = (id: FamilyFilter) => id === ALL_FAMILIES ? "All" : families.find((entry) => entry.id === id)?.label ?? id;

  return <DetailModal eyebrow={`${member.name} · ${member.poses.length} poses`} title="Pick a pose" accent="gold" variant="sheet" closeLabel="Close the pose picker" onClose={onClose}>
    <div className="forge-pose-sheet">
      <label className="forge-pose-search"><span>Search poses</span>
        <input type="search" value={query} placeholder="kick, block, fallen…" aria-describedby={countId} onChange={(event) => { setQuery(event.target.value); setActive(0); }} />
      </label>
      <RadioSegment label="Pose family" options={[ALL_FAMILIES, ...families.map((entry) => entry.id)]} value={family} onChange={filter} optionLabel={familyLabel} render={familyLabel} className="forge-chips forge-pose-families" />
      <p className="forge-pose-count" id={countId} aria-live="polite">{shown.length === member.poses.length ? `${shown.length} poses` : `${shown.length} of ${member.poses.length} poses`}</p>
      {shown.length ? <div className="forge-pose-grid" role="listbox" aria-label={`${member.name}'s poses`} ref={grid}>
        {shown.map((pose, index) => <div key={pose.id} role="option" aria-selected={pose.id === current} tabIndex={index === at ? 0 : -1} className="forge-pose-cell"
          ref={(node) => { cells.current[index] = node; }} onClick={() => onPick(pose.id)} onKeyDown={(event) => keys(event, index, pose)} onFocus={() => setActive(index)}>
          <img src={pose.thumb} alt="" width={192} height={144} loading={index < FIRST_SCREEN ? "eager" : "lazy"} decoding="async" draggable={false} />
          <span>{pose.name}</span>
        </div>)}
      </div> : <p className="forge-hint forge-pose-none">No pose matches “{query}”. <button type="button" className="button ghost" onClick={() => { setQuery(""); filter(ALL_FAMILIES); }}>Show every pose</button></p>}
    </div>
  </DetailModal>;
}

/** How many thumbnails the sheet shows on first paint (4 rows of 3 on a small phone); they load first, the rest lazily. */
const FIRST_SCREEN = 12;
/** Once a character is selected, its first screen of thumbnails is fetched while the browser is idle (about 40 KB),
 * so the sheet paints them at once when it opens. */
function usePrefetchedThumbnails(member: CastMember) {
  useEffect(() => {
    const load = () => member.poses.slice(0, FIRST_SCREEN).forEach((pose) => { const image = new Image(); image.decoding = "async"; image.src = pose.thumb; });
    if (typeof window.requestIdleCallback === "function") { const handle = window.requestIdleCallback(load, { timeout: 1200 }); return () => window.cancelIdleCallback(handle); }
    const timer = window.setTimeout(load, 300);
    return () => window.clearTimeout(timer);
  }, [member]);
}

/**
 * The Pose button for a character, and its sheet. `pose` null is the ready stance. `label` replaces the button's
 * thumbnail and pose name with plain words ("Change pose") where the pose is already named beside it.
 */
export function ForgePosePicker({ member, pose, retired, onPick, label, tour }: { member: CastMember; pose: string | null; retired: boolean; onPick: (pose: string | null) => void; label?: string; tour?: string }) {
  const [open, setOpen] = useState(false);
  usePrefetchedThumbnails(member);
  const current = pose && !retired ? pose : DEFAULT_POSE;
  const shown = member.poses.find((entry) => entry.id === current) ?? member.poses[0];
  const pick = (id: string) => { setOpen(false); onPick(id === DEFAULT_POSE ? null : id); };
  return <>
    {label ? <button type="button" className="button ghost" aria-haspopup="dialog" data-tour={tour} onClick={() => setOpen(true)}>{label}<span className="sr-only">: {member.name}, {shown?.name ?? "Ready stance"}</span></button>
      : <button type="button" className="button ghost forge-pose-button" aria-haspopup="dialog" data-tour={tour} onClick={() => setOpen(true)}>
        {shown && <img src={shown.thumb} alt="" width={64} height={48} />}
        <span><small>Pose{retired ? " · retired, showing the ready stance" : ""}</small>{shown?.name ?? "Ready stance"}</span>
      </button>}
    {open && <PoseSheet member={member} current={current} onPick={pick} onClose={() => setOpen(false)} />}
  </>;
}
