// The board spot picker (framework §2.9, SM2-245): a dev-only page (spot-picker.html, never in a build) for placing a
// chapter's spaces on its delivered board art. Pick a chapter, load the art (a file from the artist, or a backdrop
// already in the app), drag each space onto the art or select it and tap where it goes, nudge it with the arrow keys,
// and export board.json. The board's paths are drawn so a crossing or a cramped spot shows at once.
import { StrictMode, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { createRoot } from "react-dom/client";
import { loadSagaChapters, sagaEnv } from "../story/story-package";
import { SpaceGlyph } from "../story/story-board";
import { spaceName } from "../story/story-view.ts";
import { boardFile, crowded, nudge, percentAt, type Spot } from "./spot-picker-model.ts";
import "../ui/globals.css";
import "../story/story.css";
import "./spot-picker.css";
import { softFailure } from "../platform/soft-failure.ts";

const params = new URLSearchParams(location.search);
const theme = params.get("theme") === "dark" ? "dark" : params.get("theme") === "light" ? "light" : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
document.documentElement.dataset.theme = theme;
document.documentElement.style.colorScheme = theme;

const BACKDROPS = import.meta.glob<string>("../assets/locations/backdrops/*.webp", { eager: true, query: "?url&no-inline", import: "default" });
const backdropName = (path: string) => path.split("/").at(-1)!.replace(/\.webp$/, "");

type Tile = { id: string; kind: string; x: number; y: number; label?: string };

function Picker() {
  const env = sagaEnv();
  const chapters = useMemo(() => [...env.pkg.chapters.values()].filter((chapter) => chapter.board), [env]);
  const [chapterId, setChapterId] = useState(chapters[0]?.id ?? "");
  const chapter = env.pkg.chapters.get(chapterId)!;
  const board = chapter.board as unknown as { tiles: Map<string, Tile>; edges: [string, string][]; art?: string };
  const [spots, setSpots] = useState<Record<string, Spot>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [art, setArt] = useState<{ url: string; name: string; aspect: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const dragging = useRef<string | null>(null);

  const placed = (tile: Tile): Spot => spots[tile.id] ?? { x: tile.x, y: tile.y };
  const all = useMemo(() => Object.fromEntries([...board.tiles.values()].map((tile) => [tile.id, placed(tile)])), [board, spots]); // eslint-disable-line react-hooks/exhaustive-deps
  const aspect = art?.aspect ?? 1.6;
  const tooClose = useMemo(() => crowded(all, { aspect }), [all, aspect]);
  const cramped = new Set(tooClose.flat());
  const exported = useMemo(() => `${JSON.stringify(boardFile(board as never, spots, art ? `boards/${art.name}` : null), null, 2)}\n`, [board, spots, art]);

  const move = (id: string, spot: Spot) => setSpots((current) => ({ ...current, [id]: spot }));
  const pointAt = (event: PointerEvent) => percentAt(frame.current!.getBoundingClientRect(), event.clientX, event.clientY);
  const chooseChapter = (id: string) => { setChapterId(id); setSpots({}); setSelected(null); };
  const loadArt = (url: string, name: string) => {
    const image = new Image();
    image.onload = () => setArt({ url, name, aspect: image.naturalHeight / image.naturalWidth || 1.6 });
    image.src = url;
  };
  const onKey = (event: KeyboardEvent, id: string) => {
    const step = event.shiftKey ? 2 : 0.5;
    const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!delta) return;
    event.preventDefault();
    move(id, nudge(all[id], delta[0], delta[1]));
  };
  const download = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([exported], { type: "application/json" }));
    link.download = "board.json";
    link.click();
    URL.revokeObjectURL(link.href);
  };
  const copy = async () => { try { await navigator.clipboard.writeText(exported); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch (error) { softFailure("lab-spot-copy", error); setCopied(false); } };

  return <main className="spot-picker">
    <header className="spot-picker-bar">
      <h1>Board spot picker <small>dev only</small></h1>
      <label>Chapter
        <select value={chapterId} onChange={(event) => chooseChapter(event.target.value)}>
          {chapters.map((entry) => <option key={entry.id} value={entry.id}>{entry.id}: {entry.title}</option>)}
        </select>
      </label>
      <label>Art from a file
        <input type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; if (file) loadArt(URL.createObjectURL(file), file.name.replace(/\.[a-z0-9]+$/i, "")); }} />
      </label>
      <label>Or a backdrop
        <select value="" onChange={(event) => event.target.value && loadArt(BACKDROPS[event.target.value], backdropName(event.target.value))}>
          <option value="">Choose…</option>
          {Object.keys(BACKDROPS).sort().map((path) => <option key={path} value={path}>{backdropName(path)}</option>)}
        </select>
      </label>
    </header>
    <div className="spot-picker-body">
      <div className="spot-picker-frame" ref={frame} style={{ aspectRatio: `1 / ${aspect}`, ...(art ? { backgroundImage: `url("${art.url}")` } : {}) } as CSSProperties}
        onPointerDown={(event) => { if (event.target === frame.current && selected) move(selected, pointAt(event)); }}
        onPointerMove={(event) => { if (dragging.current) move(dragging.current, pointAt(event)); }}
        onPointerUp={() => { dragging.current = null; }}>
        <svg className="spot-picker-paths" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {board.edges.map(([from, to]) => <line key={`${from}-${to}`} x1={all[from]?.x} y1={all[from]?.y} x2={all[to]?.x} y2={all[to]?.y} vectorEffect="non-scaling-stroke" />)}
        </svg>
        {[...board.tiles.values()].map((tile) => {
          const spot = all[tile.id];
          return <button key={tile.id} type="button" className={`spot-picker-spot saga-space is-${tile.kind}${selected === tile.id ? " is-selected" : ""}${cramped.has(tile.id) ? " is-cramped" : ""}`}
            style={{ left: `${spot.x}%`, top: `${spot.y}%` }} aria-pressed={selected === tile.id}
            aria-label={`${tile.id}, ${tile.label ?? spaceName(tile.kind)}, at ${spot.x}, ${spot.y}${cramped.has(tile.id) ? ", too close to another space" : ""}. Arrow keys move it.`}
            onPointerDown={(event) => { event.stopPropagation(); event.currentTarget.setPointerCapture?.(event.pointerId); dragging.current = tile.id; setSelected(tile.id); }}
            onFocus={() => setSelected(tile.id)} onKeyDown={(event) => onKey(event, tile.id)}>
            <SpaceGlyph kind={tile.kind} /><small>{tile.id}</small>
          </button>;
        })}
      </div>
      <aside className="spot-picker-side">
        <p className="spot-picker-help">Drag a space, or select it and tap where it goes. Arrow keys move it by 0.5% (Shift: 2%). {art ? `Art: ${art.name}.` : "No art loaded: the spaces sit where the package has them."}</p>
        {selected && <p className="spot-picker-now"><b>{selected}</b> {spaceName(board.tiles.get(selected)!.kind)} at {all[selected].x}, {all[selected].y}
          {spots[selected] && <button type="button" onClick={() => setSpots(({ [selected]: _gone, ...rest }) => rest)}>Put back</button>}</p>}
        <p className={`spot-picker-warn${tooClose.length ? " is-on" : ""}`} role="status">{tooClose.length ? `Too close to tap on a phone: ${tooClose.map((pair) => pair.join(" and ")).join("; ")}.` : "Every space is far enough from the next to tap on a phone."}</p>
        <div className="spot-picker-actions">
          <button type="button" onClick={copy}>{copied ? "Copied" : "Copy board.json"}</button>
          <button type="button" onClick={download}>Download board.json</button>
          <button type="button" onClick={() => setSpots({})} disabled={!Object.keys(spots).length}>Reset</button>
        </div>
        <label className="spot-picker-out">board.json for chapters/{chapterId}/
          <textarea readOnly value={exported} rows={12} />
        </label>
      </aside>
    </div>
  </main>;
}

// Every chapter, loaded before the first render (app/story/story-package.ts loads chapters on demand).
loadSagaChapters("all").then(() => createRoot(document.getElementById("spot-picker")!).render(<StrictMode><Picker /></StrictMode>));
