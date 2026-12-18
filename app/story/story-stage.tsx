// The third-person scene player (framework S12, SM2-115/119): the scene's backdrop, the cast's acting poses, speech
// bubbles for lines (the speaker lit, the others stepped back), a caption card for narration in its
// voice (the Night Book, a memo), stage directions for actions, and the scene's choices. One beat per tap; Skip is on
// every beat and runs to the next choice (choices are never made for the player) or the end. With art missing the
// stage is paper and ink: a placeholder backdrop with the place's name, silhouettes with names.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useModalDialog } from "../ui/modal-dialog";
import { sagaBackdrop, sagaNames, sagaPlaceName, sagaSprite, sagaStoryArt } from "./story-assets";
import { crossedPaths, laterLeads, stageScene, type RunEnv, type RunState, type StageBeat } from "./story-view.ts";
import type { PoseId } from "../mat/fighter-sprites";
import { actingCast, type StageActor } from "./story-acting";
import { readTime, scenePosition, type SceneCheckpoint, type ScenePick } from "./scene-playback";
import "./story-effects.css";

export type { ScenePick } from "./scene-playback";

const VOICE: Record<string, string> = { night_book: "Night Book", memo: "Memo", sticky_note: "Sticky note", overheard: "Overheard", minutes: "Minutes", bulletin: "Bulletin", narrator_caption: "Narrator", receipt: "Receipt" };
function StageActorArt({ member, pose }: { member: StageActor; pose?: PoseId }) {
  const [unavailable, setUnavailable] = useState<string>();
  const actingUrl = member.featured || !pose ? sagaStoryArt("acting", member.art) : undefined;
  if (actingUrl && unavailable !== actingUrl) {
    return <img key={actingUrl} src={actingUrl} alt="" decoding="async" data-story-pose={member.art} onError={() => setUnavailable(actingUrl)} />;
  }
  const fallback = sagaSprite(member.id, pose);
  return fallback.url ? <img key={fallback.url} src={fallback.url} alt="" decoding="async" className={fallback.source === "portrait" ? "is-portrait" : undefined} /> : <span className="saga-silhouette" />;
}

export function SagaStage({ env, state, sceneId, still, fast, title, checkpoint, onCheckpoint, onLeave, leaveLabel = "Save and exit", onDone }: { env: RunEnv; state: RunState; sceneId: string; still: boolean; fast?: boolean; title?: string; checkpoint?: SceneCheckpoint; onCheckpoint?: (checkpoint: SceneCheckpoint) => void; onLeave?: () => void; leaveLabel?: string; onDone: (picks: ScenePick[]) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useModalDialog(ref, true);
  const script = useMemo(() => stageScene(env, state, sceneId), [env, state, sceneId]);
  const [{ scene: sceneAt, index: beatAt, picks }, setPosition] = useState(() => scenePosition(script, sceneId, checkpoint));
  const [autoRead, setAutoRead] = useState(false);
  const [readingPace, setReadingPace] = useState(1);
  const beats = useMemo(() => script.beatsOf(sceneAt), [script, sceneAt]);
  const scene = script.scene(sceneAt);
  const beat: StageBeat | undefined = beats[beatAt];
  const canGoBack = beatAt > 0 && !beats[beatAt - 1]?.choice;
  const finish = (made = picks) => onDone(made);
  // An empty or missing scene closes at once (nothing to read).
  useEffect(() => { if (!beats.length) finish(); }, [beats.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!autoRead || beat?.choice) nextRef.current?.focus({ preventScroll: true }); }, [sceneAt, beatAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const moveTo = (scene: string, index: number, made = picks) => {
    const entry = script.beatsOf(scene)[index];
    if (entry?.choice) setAutoRead(false);
    setPosition({ scene, index, picks: made });
    if (entry) onCheckpoint?.({ root: sceneId, scene, beat: String(entry.beat.id), picks: made });
  };

  const advance = () => {
    if (!beat || beat.choice) return;
    if (beatAt + 1 < beats.length) moveTo(sceneAt, beatAt + 1);
    else finish();
  };
  const previous = () => {
    if (!canGoBack) return;
    setAutoRead(false);
    moveTo(sceneAt, beatAt - 1);
  };
  /** Skip: on to the next choice in this scene, or the end. */
  const skip = () => {
    const choiceAt = beats.findIndex((entry, index) => index > beatAt && entry.choice);
    if (beat?.choice) return;
    setAutoRead(false);
    if (choiceAt >= 0) moveTo(sceneAt, choiceAt); else finish();
  };
  const choose = (option: number) => {
    if (!beat?.choice) return;
    const made = [...picks, { scene: beat.scene, beat: String(beat.beat.id), option }];
    const goto = beat.choice.options[option]?.goto;
    if (goto && script.scene(goto)) { moveTo(goto, 0, made); return; }
    if (beatAt + 1 < beats.length) moveTo(sceneAt, beatAt + 1, made); else finish(made);
  };

  useEffect(() => {
    if (!autoRead || !beat || beat.choice) return;
    let timer: number;
    const schedule = () => {
      window.clearTimeout(timer);
      if (document.visibilityState !== "hidden") timer = window.setTimeout(advance, readTime(beat.beat.text ?? "") / readingPace);
    };
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", schedule); };
  }, [autoRead, sceneAt, beatAt, readingPace]); // eslint-disable-line react-hooks/exhaustive-deps
  const onKey = (event: ReactKeyboardEvent<HTMLDialogElement>) => {
    if (event.target instanceof HTMLSelectElement) return;
    if (event.key === "ArrowLeft" || event.key === "PageUp") { event.preventDefault(); previous(); return; }
    if (beat?.choice) return;
    if (event.key === "ArrowRight" || event.key === "PageDown") { event.preventDefault(); advance(); }
  };

  let backdropId = scene?.backdrop;
  let onstage: string[] | undefined;
  for (const { beat: frame } of beats.slice(0, beatAt + 1)) {
    backdropId = frame.backdrop ?? backdropId;
    if (Array.isArray(frame.onstage)) onstage = frame.onstage;
  }
  const cast = actingCast((scene?.cast ?? []).filter((actor: StageActor) => !onstage || onstage.includes(actor.id)), sceneAt, beat?.beat.id ?? "");
  // Perspective links (framework §1.2): this chapter's other side, and a character who leads a later arc.
  // The note shows on the first beat of the run's first scene only.
  const crossed = beatAt === 0 && sceneAt === script.first && !(state.seenScenes ?? []).length ? crossedPaths(env, state.chapterId) : [];
  const leadsLater = laterLeads(env, state.chapterId, sceneAt);
  const speaker = cast.find((entry) => entry.id === beat?.speaker);
  const speakerSide = speaker ? speaker.side ?? "left" : "off-stage";
  const backdrop = sagaBackdrop(backdropId);
  const cue = beat?.beat.cue?.visual ?? (beatAt === 0 ? scene?.cue?.visual ?? "reveal" : undefined);
  const accent = !beat?.beat.continues && (cue === "reveal" || cue === "impact");
  const voice = beat && !beat.speaker && beat.beat.kind === "caption" ? VOICE[beat.beat.delivery] ?? "Narrator" : null;
  return <dialog ref={ref} className={`saga-stage${still ? " is-still" : ""}${fast ? " is-fast" : ""}`} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); if (autoRead) setAutoRead(false); else onLeave?.(); }} onKeyDown={onKey}>
    <div className={`saga-stage-set${backdrop ? " has-backdrop" : ""}`} data-visual-cue={cue}>
      {backdrop ? <img className="saga-stage-backdrop" src={backdrop} alt="" decoding="async" /> : <span className="saga-stage-placeholder" aria-hidden="true">{backdropId ? sagaPlaceName(backdropId) : "Somewhere in the Dojo"}</span>}
      {accent && !still && <span key={`${sceneAt}-${beatAt}-accent`} className="saga-stage-accent" aria-hidden="true" />}
      <header className="saga-stage-head">
        <span id={titleId} className="saga-eyebrow">{title ?? "Scene"}</span>
        {onLeave && <button type="button" className="saga-skip" onClick={onLeave} aria-label={leaveLabel === "Save and exit" ? "Save and exit to the chapters" : undefined}>{leaveLabel}</button>}
        {beat?.choice ? <span className="saga-stage-count">Choice required</span> : <button type="button" className="saga-skip" onClick={skip}>{beats.some((entry, index) => index > beatAt && entry.choice) ? "Skip to choice" : "Skip scene"}</button>}
      </header>
      <div className="saga-cast" aria-hidden="true">
        {cast.map((member) => {
          const speaking = beat?.speaker === member.id;
          const pose = (speaking ? beat?.beat.pose : undefined) ?? member.pose;
          return <figure key={member.id} className={`saga-actor is-${member.side ?? "left"}${speaking ? " is-speaking" : beat?.speaker && !member.featured ? " is-listening" : ""}`} data-gesture={member.featured || speaking || undefined}>
            <StageActorArt member={member} pose={pose} />
            {leadsLater.has(member.id) && <span className="saga-later-lead">Lead in a later arc</span>}
          </figure>;
        })}
      </div>
      {cast.length > 0 && <details className="saga-stage-cast-list"><summary>Cast</summary><ul>{cast.map((member) => <li key={member.id}>{sagaNames.fighter(member.id)}</li>)}</ul></details>}
      {crossed.length > 0 && <aside className="saga-margin-note" aria-label="Crossed Paths">{crossed.map((path) => <p key={`${path.event}-${path.arcNumber}`}>You saw this from {sagaNames.fighter(path.lead)}'s side in Arc {path.arcNumber}, ch {path.chapterNumber}: “{path.chapterTitle}”.</p>)}</aside>}
      {beat && <div className={`saga-beat${accent ? " is-accent" : ""}`} key={`${sceneAt}-${beatAt}`} aria-live="polite">
        {beat.choice ? <div className="saga-stage-choice" role="group" aria-label={beat.choice.prompt || "Choose"}>
          {beat.choice.prompt && <p className="saga-stage-prompt">{beat.choice.prompt}</p>}
          {beat.choice.options.map((option, index) => <button key={index} type="button" className="saga-option" ref={index === 0 ? nextRef : undefined} onClick={() => choose(index)}><b>{option.label}</b></button>)}
        </div>
          : beat.speaker ? <p className={`saga-bubble from-${speakerSide}`}><b>{sagaNames.fighter(beat.speaker)}{!speaker && <small> · Offstage</small>}</b>{beat.beat.text}</p>
          : beat.beat.kind === "action" ? <p className="saga-direction">{beat.beat.text}</p>
          : <p className={`saga-caption is-${beat.beat.delivery ?? "narrator"}`}>{voice && <b>{voice}</b>}{beat.beat.text}</p>}
      </div>}
      <footer className="saga-stage-foot">
        <span className="saga-stage-count"><span className="sr-only">Frame {beatAt + 1} of {beats.length}</span><span aria-hidden="true">{beatAt + 1} / {beats.length}</span></span>
        {canGoBack && <button type="button" className="saga-skip" onClick={previous} aria-label="Previous line">Previous</button>}
        {!beat?.choice && <button type="button" className="saga-skip" aria-pressed={autoRead} title="Dialogue advances until your next choice" onClick={() => setAutoRead((reading) => !reading)}>{autoRead ? "Pause reading" : "Auto-read"}</button>}
        {autoRead && !beat?.choice && <select className="saga-stage-pace" aria-label="Auto-read pace" value={readingPace} onChange={(event) => setReadingPace(Number(event.target.value))}>
          <option value={0.75}>Slow</option><option value={1}>Normal</option><option value={1.5}>Fast</option>
        </select>}
        {!beat?.choice && <button ref={nextRef} type="button" className="saga-next" onClick={advance}>{beatAt + 1 < beats.length ? "Next" : "Done"} <span aria-hidden="true">▶</span></button>}
      </footer>
    </div>
  </dialog>;
}

export default SagaStage;
