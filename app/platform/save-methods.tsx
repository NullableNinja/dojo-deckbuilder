// The backup and restore choices in Settings' save panel (app/platform/profile-save.tsx): a save file or a save code,
// and the preview of what a restore would change.
import type { previewBundle } from "./profile-bundle";

export type SaveMethod = "file" | "code";
export type SaveTask = "backup" | "restore";

export function SaveMethodChoices({ task, onChoose }: { task: SaveTask; onChoose: (method: SaveMethod) => void }) {
  const backup = task === "backup";
  return <div className="save-method-choices">
    <article className="save-card">
      <h3>Save file</h3>
      <p>Carries career progress, settings, replay history and matches in progress. Choose this for the fullest portable backup.</p>
      <button type="button" className="button primary" onClick={() => onChoose("file")}>{backup ? "Use a save file" : "Restore from a save file"}</button>
    </article>
    <article className="save-card">
      <h3>Transfer code</h3>
      <p>Carries career progress, campaign runs and settings in a copyable code. Replays and saved duels stay on the original device.</p>
      <button type="button" className="button ghost" onClick={() => onChoose("code")}>{backup ? "Use a transfer code" : "Restore from a transfer code"}</button>
    </article>
  </div>;
}

type Preview = ReturnType<typeof previewBundle>;

export function RestoreChanges({ changes, confirmed, onConfirm }: { changes: Preview; confirmed: boolean; onConfirm: (confirmed: boolean) => void }) {
  return <>
    <h3>Changes on this device</h3>
    {changes.groups.length ? <dl className="save-change-list">{changes.groups.map((group) => <div key={group.name}>
      <dt>{group.name}</dt>
      <dd>{[group.added && `${group.added} added`, group.merged && `${group.merged} merged`, group.replaced && `${group.replaced} replaced`].filter(Boolean).join(" · ")}</dd>
    </div>)}</dl> : <p>This save matches the records already on this device.</p>}
    {changes.protectedRuns.length > 0 && <label className="save-replace-confirm">
      <input type="checkbox" checked={confirmed} onChange={(event) => onConfirm(event.target.checked)} />
      Replace my in-progress records in {changes.protectedRuns.join(", ")}.
    </label>}
  </>;
}
