// The third-person scene player (framework S12, SM2-115/119): the scene's backdrop, the cast's sprites from the fighter
// sprite packs (the speaker lit, the others stepped back), speech bubbles for lines, a caption card for narration in its
// voice (the Night Book, a memo), stage directions for actions, and the scene's choices. One beat per tap; Skip is on
// every beat and runs to the next choice (choices are never made for the player) or the end. With art missing the
// stage is paper and ink: a placeholder backdrop with the place's name, silhouettes with names.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useModalDialog } from "../ui/modal-dialog";
import { sagaBackdrop, sagaNames, sagaPlaceName, sagaSprite, sagaStoryArt } from "./story-assets";
import { crossedPaths, laterLeads, stageScene, type RunEnv, type RunState, type StageBeat } from "./story-view.ts";
import type { PoseId } from "../mat/fighter-sprites";
import { actingCast, type StageActor } from "./story-acting";

export type ScenePick = { scene: string; beat: string; option: number };

const VOICE: Record<string, string> = { night_book: "Night Book", memo: "Memo", sticky_note: "Sticky note", overheard: "Overheard", minutes: "Minutes", bulletin: "Bulletin", narrator_caption: "Narrator", receipt: "Receipt" };
const POSES = new Set(["ready-stance", "taunt", "thinking", "victory", "defeat", "yell-kiai", "entrance", "focus", "winded", "recovering", "belt-up-bow", "knockdown"]);

function StageActorArt({ member, pose }: { member: StageActor; pose: PoseId }) {
  const [unavailable, setUnavailable] = useState<string>();
  const actingUrl = member.art ? sagaStoryArt("acting", member.art) : undefined;
  if (actingUrl && unavailable !== actingUrl) {
    return <img key={actingUrl} src={actingUrl} alt="" decoding="async" data-story-pose={member.art} onError={() => setUnavailable(actingUrl)} />;
  }
  const fallback = sagaSprite(member.id, pose);
  return fallback.url ? <img key={fallback.url} src={fallback.url} alt="" decoding="async" className={fallback.source === "portrait" ? "is-portrait" : undefined} /> : <span className="saga-silhouette" />;
}

export function SagaStage({ env, state, sceneId, still, title, onDone }: { env: RunEnv; state: RunState; sceneId: string; still: boolean; title?: string; onDone: (picks: ScenePick[]) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useModalDialog(ref, true);
  const script = useMemo(() => stageScene(env, state, sceneId), [env, state, sceneId]);
  const [sceneAt, setSceneAt] = useState(script.first ?? sceneId);
  const [beatAt, setBeatAt] = useState(0);
  const [picks, setPicks] = useState<ScenePick[]>([]);
  const beats = useMemo(() => script.beatsOf(sceneAt), [script, sceneAt]);
  const scene = script.scene(sceneAt);
  const beat: StageBeat | undefined = beats[beatAt];
  const finish = (made = picks) => onDone(made);
  // An empty or missing scene closes at once (nothing to read).
  useEffect(() => { if (!beats.length) finish(); }, [beats.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { nextRef.current?.focus({ preventScroll: true }); }, [sceneAt, beatAt]);

  const advance = () => {
    if (!beat || beat.choice) return;
    if (beatAt + 1 < beats.length) setBeatAt(beatAt + 1);
    else finish();
  };
  /** Skip: on to the next choice in this scene, or the end. */
  const skip = () => {
    const choiceAt = beats.findIndex((entry, index) => index > beatAt && entry.choice);
    if (beat?.choice) return;
    if (choiceAt >= 0) setBeatAt(choiceAt); else finish();
  };
  const choose = (option: number) => {
    if (!beat?.choice) return;
    const made = [...picks, { scene: beat.scene, beat: String(beat.beat.id), option }];
    setPicks(made);
    const goto = beat.choice.options[option]?.goto;
    if (goto && script.scene(goto)) { setSceneAt(goto); setBeatAt(0); return; }
    if (beatAt + 1 < beats.length) setBeatAt(beatAt + 1); else finish(made);
  };
  const onKey = (event: ReactKeyboardEvent<HTMLDialogElement>) => {
    if (beat?.choice) return;
    if (event.key === "ArrowRight" || event.key === "PageDown") { event.preventDefault(); advance(); }
  };

  const cast = actingCast(scene?.cast ?? [], sceneAt, beat?.beat.id ?? "");
  // Perspective links (framework §1.2): this chapter's other side, and a character who leads a later arc.
  // The note shows on the first beat of the run's first scene only.
  const crossed = beatAt === 0 && sceneAt === script.first && !(state.seenScenes ?? []).length ? crossedPaths(env, state.chapterId) : [];
  const leadsLater = laterLeads(env, state.chapterId, sceneAt);
  const speaker = cast.find((entry) => entry.id === beat?.speaker);
  const speakerSide = speaker ? speaker.side ?? "left" : "off-stage";
  const backdrop = sagaBackdrop(scene?.backdrop);
  const voice = beat && !beat.speaker && beat.beat.kind === "caption" ? VOICE[beat.beat.delivery] ?? "Narrator" : null;
  return <dialog ref={ref} className={`saga-stage${still ? " is-still" : ""}`} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); skip(); }} onKeyDown={onKey}>
    <div className={`saga-stage-set${backdrop ? " has-backdrop" : ""}`} onClick={(event) => { if (event.target === event.currentTarget) advance(); }}>
      {backdrop ? <img className="saga-stage-backdrop" src={backdrop} alt="" decoding="async" /> : <span className="saga-stage-placeholder" aria-hidden="true">{scene?.backdrop ? sagaPlaceName(scene.backdrop) : "Somewhere in the Dojo"}</span>}
      <header className="saga-stage-head">
        <span id={titleId} className="saga-eyebrow">{title ?? "Scene"}</span>
        <button type="button" className="saga-skip" onClick={skip} disabled={Boolean(beat?.choice)}>Skip scene</button>
      </header>
      <div className="saga-cast" aria-hidden="true">
        {cast.map((member) => {
          const speaking = beat?.speaker === member.id;
          const pose = (speaking && beat?.beat.pose && POSES.has(beat.beat.pose) ? beat.beat.pose : member.pose && POSES.has(member.pose) ? member.pose : "ready-stance") as PoseId;
          return <figure key={member.id} className={`saga-actor is-${member.side ?? "left"}${speaking ? " is-speaking" : beat?.speaker && !member.featured ? " is-listening" : ""}`}>
            <StageActorArt member={member} pose={pose} />
            <figcaption>{sagaNames.fighter(member.id)}</figcaption>
            {leadsLater.has(member.id) && <span className="saga-later-lead">Lead in a later arc</span>}
          </figure>;
        })}
      </div>
      {crossed.length > 0 && <aside className="saga-margin-note" aria-label="Crossed Paths">{crossed.map((path) => <p key={`${path.event}-${path.arcNumber}`}>You saw this from {sagaNames.fighter(path.lead)}'s side in Arc {path.arcNumber}, ch {path.chapterNumber}: “{path.chapterTitle}”.</p>)}</aside>}
      {beat && <div className="saga-beat" key={`${sceneAt}-${beatAt}`} aria-live="polite">
        {beat.choice ? <div className="saga-stage-choice" role="group" aria-label={beat.choice.prompt || "Choose"}>
          {beat.choice.prompt && <p className="saga-stage-prompt">{beat.choice.prompt}</p>}
          {beat.choice.options.map((option, index) => <button key={index} type="button" className="saga-option" ref={index === 0 ? nextRef : undefined} onClick={() => choose(index)}><b>{option.label}</b></button>)}
        </div>
          : beat.speaker ? <p className={`saga-bubble from-${speakerSide}`}><b>{sagaNames.fighter(beat.speaker)}</b>{beat.beat.text}</p>
          : beat.beat.kind === "action" ? <p className="saga-direction">{beat.beat.text}</p>
          : <p className={`saga-caption is-${beat.beat.delivery ?? "narrator"}`}>{voice && <b>{voice}</b>}{beat.beat.text}</p>}
      </div>}
      <footer className="saga-stage-foot">
        <span className="saga-stage-count" aria-hidden="true">{beatAt + 1} / {beats.length}</span>
        {!beat?.choice && <button ref={nextRef} type="button" className="saga-next" onClick={advance}>{beatAt + 1 < beats.length ? "Next" : "Done"} <span aria-hidden="true">▶</span></button>}
      </footer>
    </div>
  </dialog>;
}
