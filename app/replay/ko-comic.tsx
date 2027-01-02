// The K.O. comic, now a poster (decision 305; docs/design/ko-comic-v2/audit.md): a sheet the player opens from the
// result, never on a timer. On it: the K.O. poster (app/replay/ko-poster.tsx), Share (the poster as one picture,
// app/replay/ko-poster-image.ts), Watch the replay, "How it happened" (three moments that mattered, as stills with both HP)
// and the box score. The story is read from Instant Replay's reel of the saved match (app/replay/match-highlights.ts); with no
// saved match it falls back to the K.O. alone (app/replay/ko-story.ts). Presentation only: nothing here changes the match.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { softFailure } from "../platform/soft-failure.ts";
import { hasLocationBackdrop, locationBackdropUrl, type ArtCard } from "../cards/card-art";
import { posesFor } from "../mat/bout-reel.ts";
import { buildReel } from "./replay-reel.ts";
import type { EngineGame, SavedSession } from "../mat/engine-session.ts";
import type { KoStory } from "./ko-story.ts";
import { matchHighlights, type Highlights, type Moment } from "./match-highlights.ts";
import { koOnlySource, posterModel, posterSeats, type PosterFighter, type PosterModel } from "./ko-poster-model.ts";
import { KoPoster, KoStandee, posterSprite } from "./ko-poster";
import { renderPosterPng } from "./ko-poster-image.ts";
import { sessionCardName, type CardNameSource } from "../mat/session-card-name.ts";
import { voiceLine } from "../mat/fighter-voices";
import { trapTab } from "../ui/focus-trap";
import { useShellHold } from "../shell/shell-busy-hooks";
export { koStory } from "./ko-story.ts";
import "./ko-comic.css";

type Seat = 0 | 1;

type KoComicProps = {
  game: EngineGame;
  story: KoStory;
  /** Reduced motion: the poster prints whole, nothing moves. */
  still: boolean;
  /** Close the sheet (the close button and Escape). */
  onDone: () => void;
  /** The finished match as setup + decisions: the highlights, the stats and "How it happened" are read from its replay. */
  saved?: SavedSession | null;
  /** The person's seat (the mat's left). */
  human?: number;
  /** Opens Instant Replay; the button shows only when given. */
  onWatch?: () => void;
  /** The match's kind as the player knows it ("Quick Duel", "Story Mode", "Corporate Ladder"). */
  mode?: string;
  /** The person's seat was played by Auto. */
  auto?: boolean;
};

/** Up to three moments for "How it happened": the finish and the two that mattered most before it, in match order. */
function howItHappened(hl: Highlights): Moment[] {
  const rank: Moment["kind"][] = ["turn", "biggest", "low", "reversal", "opener", "belt"];
  const before = hl.moments.filter((moment) => moment.kind !== "finisher").sort((a, b) => rank.indexOf(a.kind) - rank.indexOf(b.kind)).slice(0, 2);
  const finish = hl.moments.find((moment) => moment.kind === "finisher");
  return [...before, ...(finish ? [finish] : [])].sort((a, b) => a.index - b.index);
}

function MomentStill({ moment, cards, fighters, backdrop }: { moment: Moment; cards: readonly [ArtCard, ArtCard]; fighters: readonly [PosterFighter, PosterFighter]; backdrop: string | null }) {
  const named = [{ name: fighters[0].short, maxHp: fighters[0].maxHp }, { name: fighters[1].short, maxHp: fighters[1].maxHp }] as const;
  const poses = posesFor(moment.beat, true, moment.beat.hp, named);
  const strike = moment.beat.kind === "attack" ? moment.beat : null;
  const style = backdrop ? ({ "--ko-backdrop": `url("${backdrop}")` } as CSSProperties) : undefined;
  return <li className="ko-moment">
    <div className={`ko-moment-stage${backdrop ? " has-backdrop" : ""}`} style={style} aria-hidden="true">
      <KoStandee card={cards[0]} pose={poses[0]} facing="right" className="ko-moment-fighter ko-moment-fighter--left" />
      <KoStandee card={cards[1]} pose={poses[1]} facing="left" className="ko-moment-fighter ko-moment-fighter--right" />
      {strike && strike.damage > 0 && <b className={`ko-moment-pop ko-moment-pop--${strike.attacker === 0 ? "right" : "left"}`}>−{strike.damage}</b>}
    </div>
    <p className="ko-moment-label"><b>{moment.label}</b> <span>Round {moment.round}</span></p>
    <p className="ko-moment-text">{moment.text}</p>
    <p className="ko-moment-hp">{fighters[0].short} {Math.max(0, moment.beat.hp[0])} HP · {fighters[1].short} {Math.max(0, moment.beat.hp[1])} HP</p>
  </li>;
}

function BoxScore({ hl, fighters, you }: { hl: Highlights; fighters: readonly [PosterFighter, PosterFighter]; you: Seat | null }) {
  const s = hl.stats;
  const rows: [string, [number, number]][] = [["Damage dealt", s.damage], ["Hits landed", s.hits], ["Blocks", s.blocks], ["Reversals", s.reversals], ["Biggest hit", s.biggest], ["HP left", [Math.max(0, hl.finish.hp[0]), Math.max(0, hl.finish.hp[1])]]];
  return <table className="ko-box">
    <caption>Box score</caption>
    <thead><tr><th scope="col"><span className="sr-only">Stat</span></th>{fighters.map((fighter, seat) => <th key={seat} scope="col">{fighter.short}{you === seat ? " (you)" : ""}</th>)}</tr></thead>
    <tbody>
      {rows.map(([label, pair]) => <tr key={label}><th scope="row">{label}</th>{pair.map((value, seat) => <td key={seat} className={value > pair[1 - seat] ? "is-more" : undefined}>{value}{value > pair[1 - seat] && <span className="sr-only"> (more)</span>}</td>)}</tr>)}
      {(s.belts[0] || s.belts[1]) && <tr><th scope="row">Belt</th>{s.belts.map((belt, seat) => <td key={seat}>{belt ?? "None"}</td>)}</tr>}
    </tbody>
  </table>;
}

type ShareState = "idle" | "working" | "shared" | "saved" | "copied" | "failed";
const SHARE_WORDS: Record<ShareState, string> = { idle: "", working: "Printing the poster…", shared: "Shared.", saved: "Poster saved as a picture.", copied: "Copied the headline to your clipboard.", failed: "Could not share the poster." };

export function KoComic({ game, story, still, onDone, saved = null, human = 0, onWatch, mode = "Dojo Deckbuilder", auto = false }: KoComicProps) {
  useShellHold("reveal");
  // The two fighters of the knockout, the player on the left when they are one of them (any seat count).
  const { seats, you, whole } = useMemo(() => posterSeats(game.players.length, story, human), [game.players.length, story, human]);
  const cards = useMemo(() => seats.map((seat) => game.players[seat].character) as unknown as readonly [ArtCard, ArtCard], [game, seats]);
  const fighters = useMemo(() => seats.map((seat) => ({ name: game.players[seat].character.name, short: game.players[seat].character.name.split(",")[0], maxHp: game.players[seat].maxHp })) as unknown as readonly [PosterFighter, PosterFighter], [game, seats]);
  const reel = useMemo(() => (saved && whole ? buildReel(saved) : null), [saved, whole]);
  const cardName = useMemo(() => reel?.cardName ?? ((id: string) => sessionCardName(game as unknown as CardNameSource, id)), [reel, game]);
  const hl = useMemo(() => (reel ? matchHighlights(reel, you) : null)
    ?? matchHighlights(koOnlySource(story, seats, [game.players[seats[0]].hp, game.players[seats[1]].hp], fighters, cardName), you), [reel, game, story, seats, fighters, cardName, you]);
  const partial = !reel;
  const location = game.currentLocation as ArtCard | null;
  const backdrop = hasLocationBackdrop(location) ? locationBackdropUrl(location) ?? null : null;
  const winner = (hl?.winner ?? 0) as Seat;
  const quote = reel?.closing[winner] ?? voiceLine(String(cards[winner].catalogId), "win", game.seed ^ story.round);
  const model: PosterModel | null = useMemo(() => hl && posterModel({ hl, fighters, you, mode, place: location?.name ?? null, auto, cardName, quote, partial }), [hl, fighters, you, mode, location, auto, cardName, quote, partial]);

  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const poster = useRef<HTMLElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  // Opened before paint, as every dialog is (app/ui/modal-dialog.ts). Not through openModal: the comic holds the shell
  // as a reveal (useShellHold), not as a modal.
  useLayoutEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // A modal <dialog> sits in the browser's top layer, above the shell and the mat, with the page beneath inert.
    const node = dialog.current;
    if (node && !node.open) { try { node.showModal(); } catch (error) { softFailure("ko-comic-show-modal", error); node.setAttribute("open", ""); } }
    heading.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); done.current(); } else trapTab(event, dialog.current); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (node?.open) node.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const [share, setShare] = useState<ShareState>("idle");
  const downloadUrl = useRef<string | null>(null);
  useEffect(() => () => { if (downloadUrl.current) URL.revokeObjectURL(downloadUrl.current); }, []);
  const sharePoster = async () => {
    if (!model || !poster.current) return;
    setShare("working");
    const loserSide = model.winnerSide === "left" ? "right" : "left";
    const faces = (side: "left" | "right") => (side === "left" ? "right" : "left");
    const text = `${model.headline}. ${model.deck} #DojoDeckbuilder`;
    try {
      const blob = await renderPosterPng(model, { backdrop, winner: posterSprite(cards[model.winner], "victory", faces(model.winnerSide)), loser: posterSprite(cards[model.loser], "defeat", faces(loserSide)) }, poster.current);
      const file = blob ? new File([blob], "dojo-deckbuilder-ko.png", { type: "image/png" }) : null;
      if (file && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: model.headline, text }); setShare("shared"); return; }
      if (blob) {
        const url = URL.createObjectURL(blob);
        const link = Object.assign(document.createElement("a"), { href: url, download: "dojo-deckbuilder-ko.png" });
        link.click();
        // Released when the sheet closes (no timer: the sheet waits for the player).
        if (downloadUrl.current) URL.revokeObjectURL(downloadUrl.current);
        downloadUrl.current = url;
        setShare("saved");
        return;
      }
      await navigator.clipboard?.writeText(text);
      setShare("copied");
    } catch (error) {
      setShare((error as DOMException)?.name === "AbortError" ? "idle" : "failed");
    }
  };

  if (!model || !hl) return null;
  const moments = partial ? [] : howItHappened(hl);
  return <dialog ref={dialog} className="ko-sheet-scrim" aria-labelledby="ko-title" aria-describedby="ko-summary" onCancel={(event) => { event.preventDefault(); onDone(); }}>
    <div className={`ko-sheet${still ? " is-still" : ""}`}>
      <header className="ko-sheet-head">
        <h1 id="ko-title" ref={heading} tabIndex={-1}>The K.O.</h1>
        <button type="button" className="ko-close" onClick={onDone} aria-label="Close the K.O. poster"><span aria-hidden="true">×</span></button>
      </header>
      <p id="ko-summary" className="sr-only">{model.summary}</p>
      <div className="ko-sheet-body">
        <KoPoster ref={poster} model={model} fighters={cards} backdrop={backdrop} still={still} />
        <div className="ko-side">
          <div className="ko-actions">
            <button type="button" className="ko-action ko-action--primary" onClick={sharePoster} disabled={share === "working"}><span aria-hidden="true">↗</span> Share the poster</button>
            {onWatch && <button type="button" className="ko-action" onClick={onWatch}><span aria-hidden="true">▶</span> Watch the replay</button>}
            <p className="ko-share-note" role="status" aria-live="polite">{SHARE_WORDS[share]}</p>
          </div>
          {moments.length > 1 && <section className="ko-how" aria-labelledby="ko-how-title">
            <h2 id="ko-how-title">How it happened</h2>
            <ol className="ko-moments">{moments.map((moment) => <MomentStill key={moment.index} moment={moment} cards={cards} fighters={fighters} backdrop={backdrop} />)}</ol>
          </section>}
          {!partial && <BoxScore hl={hl} fighters={fighters} you={you} />}
        </div>
      </div>
    </div>
  </dialog>;
}
