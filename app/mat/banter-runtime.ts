// LD-02 on the mat: loads the two fighters' voice files, builds each speaker's facts from what this device actually
// knows (the banter memory, the Personnel record, the Living Dojo save, the match's own event log and active time),
// asks app/mat/banter.ts what to say, and remembers the pick per match so a rerender or reload never re-rolls or replays
// it. Missing voice files fall back to the legacy lines in content/fighter-voices.json.
import { isScriptedBanter, matchBanterMode } from "../result/match-events.ts";
import { useEffect, useState } from "react";
import index from "../data/living-dojo/index.json";
import { faceOff as legacyFaceOff, rivalryFor, voiceLine } from "./fighter-voices.ts";
import { fileResult, parseBanterMemory, priorPairMatches, rememberPick, rivalryExchange, seededPick, selectInMatch, selectPostMatch, selectPreMatch, statement, pairKey, withWorldLines, type BanterContext, type BanterMemory, type Facts, type PreMatch, type Said, type Trigger, type Voice, type WorldLine } from "./banter.ts";
import { campaignDone, readLivingSave } from "../career/living-dojo";
import { readPersonnel, sealsFor } from "../career/personnel.ts";
import { saveStorage } from "../platform/save-store.ts";
import { allowedByWorld, currentWorldFlags } from "../story/world-state.ts";
import worldBanter from "../../content/world-banter.json";
import banterDropIns from "#drop-ins/banter";
import voiceLineDropIns from "#drop-ins/voice-lines";
import { mergeById, withVoiceLines } from "../../engine/content/drop-ins.mjs";
import { softFailure } from "../platform/soft-failure.ts";

import { saveKey } from "../platform/save-manifest.ts";
import { isJsonObject, writeGuarded } from "../platform/unreadable-saves.ts";
const voiceFiles = import.meta.glob<{ default: Voice }>("../data/living-dojo/voices/*.json");
const TRIGGERS = (index as unknown as { triggers: Trigger[] }).triggers ?? [];
const JUNIOR = (index as unknown as { juniorFighterIds: string[] }).juniorFighterIds ?? [];
// Voices load per fighter on demand (owner decision 126); the cache lets the three hooks share one fetch per fighter.
const cache = new Map<string, Promise<Voice | null>>();
// A voice file in another schema reads as missing, so the fighter falls back to the legacy lines.
function loadVoice(id: string): Promise<Voice | null> {
  if (!cache.has(id)) {
    const load = voiceFiles[`../data/living-dojo/voices/${id}.json`];
    cache.set(id, load ? load().then((module) => module.default.schemaVersion === 6 ? withVoiceLines(module.default, voiceLineDropIns) : null).catch((error) => { softFailure("banter-voice-load", error); return null; }) : Promise.resolve(null));
  }
  return cache.get(id)!;
}

// ---------- Memory store ----------

const KEY = saveKey("paper-fu-banter-v1");
let cached: BanterMemory | null = null;
function readBanterMemory(): BanterMemory {
  if (cached) return cached;
  try { cached = parseBanterMemory(saveStorage.getItem(KEY)); } catch { cached = parseBanterMemory(null); }
  return cached;
}
function writeBanterMemory(next: BanterMemory) {
  cached = next;
  writeGuarded(saveStorage, KEY, JSON.stringify(next), "banter record", isJsonObject); // storage blocked: banter still works this session
  return next;
}

const mastered = (id: string): boolean | undefined => { const record = readPersonnel().fighters[id]; return record ? Boolean(sealsFor(record).find((seal) => seal.id === "gold")?.earned) : undefined; };

/** The World Change lines, with every line dropped in content/additions/banter/. */
const WORLD_LINES = mergeById((worldBanter as { lines: WorldLine[] }).lines, banterDropIns) as WorldLine[];

/** The selection context; the voices carry the lines World Changes have added so far on this device. */
function context(matchId: string, mode: string, voices: Record<string, Voice | undefined>, a: string, b: string, memory: BanterMemory): BanterContext {
  const flags = currentWorldFlags();
  return { matchId, mode, voices: withWorldLines(voices, WORLD_LINES, (requires) => allowedByWorld(requires, flags)), triggers: TRIGGERS, juniorIds: JUNIOR, recent: memory.recent, legacyRivalry: rivalryFor(a, b) };
}

/** A match's banter mode from its event: "campaign" for story chapters (scripts take precedence), "carbon" for a Story Mode Carbon. */
export const banterMode = matchBanterMode;

function useVoices(ids: string[]): Record<string, Voice | undefined> | null | undefined {
  const [voices, setVoices] = useState<Record<string, Voice | undefined> | null | undefined>(undefined);
  const key = ids.join("|");
  useEffect(() => {
    let live = true;
    Promise.all(ids.map((id) => loadVoice(id))).then((loaded) => {
      if (!live) return;
      setVoices(loaded.some(Boolean) ? Object.fromEntries(ids.map((id, at) => [id, loaded[at] ?? undefined])) : null);
    });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return voices;
}

// ---------- Before the bell ----------

/** The face-off's talk: undefined while loading; a legacy taunt pair when there is no voice file. */
export function useFaceOffBanter({ matchId, mode, left, right, rightIsBoss }: { matchId: string; mode: string; left: string; right: string; rightIsBoss: boolean }): PreMatch | undefined {
  const voices = useVoices([left, right]);
  const [talk, setTalk] = useState<PreMatch | undefined>(() => readBanterMemory().picks[matchId]?.pre);
  useEffect(() => {
    if (talk || voices === undefined) return;
    if (isScriptedBanter(mode)) { setTalk({ kind: "silence" }); return; }
    if (voices === null) {
      // No voice files: the same rules with the legacy lines. A rivalry in its authored order (never for a junior),
      // else one taunt from one side, picked by the match.
      // The legacy pick is never remembered, so it is seeded from the match ID to say the same line on every render.
      const legacy = legacyFaceOff(left, right, matchId.length);
      if (legacy.rivalry && !JUNIOR.includes(left) && !JUNIOR.includes(right)) { setTalk(rivalryExchange(legacy.rivalry, () => "spoken")); return; }
      const said = (speakerId: string, text: string | null): Said | null => text ? { speakerId, text, delivery: "spoken", id: `legacy:${speakerId}`, kind: "legacy" } : null;
      const sides = [said(left, legacy.left) && { id: "left" as const, line: said(left, legacy.left)! }, !rightIsBoss && said(right, legacy.right) && { id: "right" as const, line: said(right, legacy.right)! }].filter((side): side is { id: "left" | "right"; line: Said } => Boolean(side));
      const chosen = seededPick(sides, matchId, "pre_match:speaker", pairKey(left, right));
      setTalk(chosen ? statement(chosen.line, chosen.id) : { kind: "silence" });
      return;
    }
    const memory = readBanterMemory();
    const save = readLivingSave();
    const now = Date.now();
    const last = memory.lastPlayedAt ? Date.parse(memory.lastPlayedAt) : NaN;
    const shared: Facts = { hasPlayedBefore: Boolean(memory.lastPlayedAt), ...(Number.isFinite(last) ? { daysSinceLastPlay: Math.floor((now - last) / 86_400_000) } : {}) };
    const facts: Record<string, Facts> = { [left]: { ...shared, opponentCampaignCompleted: campaignDone(save, right) }, [right]: { ...shared, opponentCampaignCompleted: campaignDone(save, left) } };
    const pick = selectPreMatch(context(matchId, mode, voices, left, right, memory), { left, right, rightIsBoss, facts, priorPairMatches: priorPairMatches(memory, left, right) });
    const said = pick.kind === "conversation" ? [{ key: pairKey(left, right), id: pick.id }] : pick.kind === "lines" ? pick.lines.filter((line): line is Said => Boolean(line)).map((line) => ({ key: line.speakerId, id: line.id })) : [];
    writeBanterMemory(rememberPick(readBanterMemory(), matchId, "pre", pick, said));
    setTalk(pick);
  }, [voices]); // eslint-disable-line react-hooks/exhaustive-deps
  return talk;
}

// ---------- During the match ----------

type CueGame = { events: { type: string; [key: string]: unknown }[]; winner: number | null; players: { id: number; hp: number; isBoss?: boolean; character: { catalogId?: string } }[] };

/** Defenses played against Attacks aimed at a seat, from the event log. */
function defenseRecord(events: CueGame["events"], seat: number) {
  const incoming = events.filter((event) => event.type === "attack" && event.defender === seat);
  return { eligible: incoming.length, defended: incoming.filter((event) => event.defense).length };
}

/**
 * The one in-match cue: checked as the match moves (and once a few seconds for long matches). Active time counts only
 * while the page is visible and the face-off is over. Returns the cue to show, once.
 */
export function useMatchCue({ matchId, mode, game, paused }: { matchId: string; mode: string; game: CueGame; paused: boolean }): Said | null {
  const ids = game.players.length === 2 ? game.players.map((seat) => seat.character.catalogId ?? "") : [];
  const voices = useVoices(ids);
  const [cue, setCue] = useState<Said | null>(null);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (paused || game.winner !== null || isScriptedBanter(mode)) return;
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") setSeconds((value) => value + 5); }, 5000);
    return () => window.clearInterval(timer);
  }, [paused, game.winner, mode]);
  useEffect(() => {
    if (!voices || ids.length !== 2 || paused || game.winner !== null || isScriptedBanter(mode)) return;
    const memory = readBanterMemory();
    if (memory.picks[matchId]?.cue !== undefined) return;
    const [a, b] = ids;
    const factsFor = (seat: number): Facts => { const record = defenseRecord(game.events, 1 - seat); return { elapsedActiveMatchSeconds: seconds, opponentEligibleActions: record.eligible, ...(record.eligible ? { opponentDefenseRatio: record.defended / record.eligible } : {}) }; };
    const last = [...game.events].reverse().find((event) => event.type === "attack");
    // Thresholds are the LD-02 runtime contract's proposals (owner decision 126), presentation only.
    const heavy = last && Number(last.damage) >= 7 && game.events.filter((event) => event.type === "attack").length >= 4 ? { attacker: ids[Number(last.attacker)], defender: ids[Number(last.defender)] } : null;
    const said = selectInMatch(context(matchId, mode, voices, a, b, memory), { speakers: [{ id: a, opponent: b, facts: factsFor(0) }, ...(a === b ? [] : [{ id: b, opponent: a, facts: factsFor(1) }])], heavyHit: heavy });
    if (!said) return;
    writeBanterMemory(rememberPick(memory, matchId, "cue", said, [{ key: said.speakerId, id: said.id }]));
    setCue(said);
  }, [voices, game.events.length, seconds, paused]); // eslint-disable-line react-hooks/exhaustive-deps
  return cue;
}

// ---------- After the match ----------

/**
 * The winner's and loser's lines. The human fighter's reactive lines use committed results (this match is filed
 * once, here); the other fighter has no career facts on this device, so it says a victory or defeat line.
 */
export function usePostMatchBanter({ matchId, mode, game, humanSeat, personnelId }: { matchId: string; mode: string; game: CueGame; humanSeat: number; personnelId: string }): { winner: Said | null; loser: Said | null } | undefined {
  const ids = game.players.length === 2 ? game.players.map((seat) => seat.character.catalogId ?? "") : [];
  const voices = useVoices(ids);
  const [lines, setLines] = useState<{ winner: Said | null; loser: Said | null } | undefined>(() => readBanterMemory().picks[matchId]?.post);
  useEffect(() => {
    if (lines || voices === undefined || game.winner === null || ids.length !== 2) return;
    const loserSeat = game.players.find((seat) => seat.id !== game.winner) ?? null;
    const winnerId = ids[game.winner], loserId = loserSeat ? ids[loserSeat.id] : null;
    if (isScriptedBanter(mode)) { setLines({ winner: null, loser: null }); return; }
    if (voices === null) {
      const legacy = (id: string | null, kind: "win" | "lose", seed: number): Said | null => { const text = id ? voiceLine(id, kind, seed) : null; return text && id ? { speakerId: id, text, delivery: "spoken", id: `legacy:${id}:${kind}`, kind: "legacy" } : null; };
      setLines({ winner: legacy(winnerId, "win", matchId.length), loser: loserSeat?.isBoss ? null : legacy(loserId, "lose", matchId.length + 1) });
      return;
    }
    const memory = readBanterMemory();
    const human = ids[humanSeat], opponent = ids[1 - humanSeat];
    const humanWon = game.winner === humanSeat;
    const personnel = readPersonnel();
    const filedInPersonnel = personnel.filed.includes(personnelId);
    // Personnel may have filed this match already: take its win back out so it is not counted twice.
    const baselineWins = Math.max(0, (personnel.fighters[human]?.wins ?? 0) - (filedInPersonnel && humanWon ? 1 : 0));
    const history = memory.fighters[human] ?? { wins: baselineWins, losses: 0 };
    const lossStreakBefore = history.lossStreak;
    const facts: Record<string, Facts> = {
      [human]: {
        fighterWinsAfter: history.wins + (humanWon ? 1 : 0),
        ...(lossStreakBefore !== undefined ? { fighterLossStreakBefore: lossStreakBefore, fighterLossStreakAfter: humanWon ? 0 : lossStreakBefore + 1 } : {}),
        pairWinStreakAfter: humanWon ? (memory.pairs[`${human}>${opponent}`]?.winStreak ?? 0) + 1 : 0,
        isDocumentedRival: Boolean(voices[human]?.rivals.includes(opponent)),
        speakerRemainingHP: game.players[humanSeat].hp,
        ...(mastered(opponent) !== undefined ? { opponentMastered: mastered(opponent)! } : {}),
      },
    };
    const pick = selectPostMatch(context(matchId, mode, voices, winnerId, loserId ?? winnerId, memory), { winner: winnerId, loser: loserId, facts, loserIsBoss: Boolean(loserSeat?.isBoss) });
    let next = rememberPick(memory, matchId, "post", pick, [pick.winner, pick.loser].filter((line): line is Said => Boolean(line)).map((line) => ({ key: line.speakerId, id: line.id })));
    if (!isScriptedBanter(mode)) next = fileResult(next, { matchId, human, opponent, humanWon, at: new Date().toISOString(), baselineWins });
    writeBanterMemory(next);
    setLines(pick);
  }, [voices, game.winner]); // eslint-disable-line react-hooks/exhaustive-deps
  return lines;
}

export const deliveryNote = (delivery: string) => delivery === "silent_gesture_or_written_note" ? "writes" : delivery === "captioned_bag_noise_no_voice" ? "captioned" : "";
