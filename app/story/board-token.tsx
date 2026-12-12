// The player's board token and agent on the roguelike boards: the paper cut-out piece (app/story/board-token-art.ts) that
// stands on Story Mode's page board (app/story-board.tsx) and the Corporate Ladder's path map (app/ladder/ladder-map.tsx),
// its hop from space to space, and the agent badge (avatar, name, token) on both run panels. The token is a
// cosmetic (app/collection/cosmetics.ts): six to start, more on the Clearance Level track. Presentation only.
import { useLayoutEffect, useRef, type RefObject } from "react";
import { AVATAR_IMAGES } from "../platform/avatar-catalog";
import { BOARD_TOKEN_ART, type TokenArt } from "./board-token-art";
import { useCareerSummary } from "../career/career-ui";
import { findCosmetic, useEquipped, worn } from "../collection/cosmetics";
import { prefersReducedMotion } from "../ui/paper-toast-context";
import { readUserPreferences } from "../platform/user-preferences";
import "./board-token.css";

const CUT_EDGE = { ink: 6, paper: 4 };

function cutStyle(art: TokenArt, edge: number) {
  return art.wire ? { strokeWidth: art.wire + edge, fill: "none" } : { strokeWidth: edge };
}

/** A token's drawing: cut out of paper with an ink line, then painted. */
export function BoardTokenArt({ id }: { id: string }) {
  const art = BOARD_TOKEN_ART[id.split(":")[1]] ?? BOARD_TOKEN_ART["paper-crane"];
  return <svg className="board-token-art" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
    <path className="bt-cut bt-cut--ink" d={art.outline} style={cutStyle(art, CUT_EDGE.ink)} />
    <path className="bt-cut bt-cut--paper" d={art.outline} style={cutStyle(art, CUT_EDGE.paper)} />
    {art.parts.map((part, index) => <path key={index} className={`bt-${part.tone}`} d={part.d} />)}
  </svg>;
}

/** The token the player wears: their choice, or the starting crane if their level no longer pays for it. */
function useWornToken() {
  const position = useCareerSummary()?.position ?? 1;
  const id = worn(useEquipped(), position).boardToken;
  return { id, name: findCosmetic(id)?.item.name ?? "Paper Crane" };
}

/** The piece on the board. The board positions it; `useTokenHop` moves it. */
export function BoardToken({ className }: { className: string }) {
  const token = useWornToken();
  return <span className={`board-token ${className}`} aria-hidden="true"><BoardTokenArt id={token.id} /></span>;
}

type Spot = { track: string; position: string; x: number; y: number };

/** Where the token stands inside the board, in the board's own scrolled coordinates. */
function spotOf(board: HTMLElement, token: HTMLElement) {
  const outer = board.getBoundingClientRect();
  const inner = token.getBoundingClientRect();
  return { x: inner.left - outer.left + board.scrollLeft, y: inner.top - outer.top + board.scrollTop };
}

/**
 * How far the arc rises above the higher of its two spaces. The boards scroll sideways, so they clip anything above
 * their padding: .ladder-path and .sm-path leave at least this much room above the highest token.
 */
const HOP_LIFT = 18;

/** An arc from the space it left to the space it landed on, with a small squash on landing. */
function hopFrom(token: HTMLElement, dx: number, dy: number) {
  const distance = Math.hypot(dx, dy);
  token.animate([
    { transform: `translate(${dx}px, ${dy}px)` },
    { transform: `translate(${dx / 2}px, ${Math.min(dy, 0) - HOP_LIFT}px)`, offset: 0.5 },
    { transform: "translate(0, 0) scale(1.1, .86)", offset: 0.86 },
    { transform: "none" },
  ], { duration: Math.min(720, 340 + distance * 0.9), easing: "ease-in-out" });
}

/** Placed on a new board (a new page, a new floor, or the first look): it drops onto its space. */
function dropIn(token: HTMLElement) {
  token.animate([
    { transform: "translateY(-16px) scale(.9)", opacity: 0.4 },
    { transform: "translateY(2px)", opacity: 1, offset: 0.6 },
    { transform: "none" },
  ], { duration: 450, easing: "cubic-bezier(.3, 1.6, .5, 1)" });
}

/**
 * Hops the board's token (`.board-token`) when its position changes. Along the same track (one page, one floor) it
 * arcs from the old space to the new one; on a new track it drops in. With reduced motion it simply appears.
 */
export function useTokenHop(board: RefObject<HTMLElement | null>, track: string, position: string) {
  const last = useRef<Spot | null>(null);
  useLayoutEffect(() => {
    const host = board.current;
    const token = host?.querySelector<HTMLElement>(".board-token");
    if (!host || !token) { last.current = null; return; }
    const from = last.current;
    const spot = { track, position, ...spotOf(host, token) };
    last.current = spot;
    if (from?.position === position || prefersReducedMotion() || typeof token.animate !== "function") return;
    if (from?.track === track) hopFrom(token, from.x - spot.x, from.y - spot.y);
    else dropIn(token);
  }, [board, track, position]);
}

/** Who is playing the run: the player's avatar and name from Settings, and the token they move on the board. */
export function AgentBadge() {
  const { displayName, avatar } = readUserPreferences();
  const token = useWornToken();
  return <div className="run-agent">
    <img className="run-agent-face" src={AVATAR_IMAGES[avatar]} alt="" />
    <span className="run-agent-name"><small>Played by</small><b>{displayName}</b></span>
    <span className="run-agent-token" title={`Board token: ${token.name}`}><BoardTokenArt id={token.id} /><span className="sr-only">Board token: {token.name}</span></span>
  </div>;
}
