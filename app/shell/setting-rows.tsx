// Setting rows (docs/design/pages/pages-plan.md, M2): a section of Settings shown as one row that says where it stands
// ("Sound · On · 60%"); its controls open in a file sheet over the page, so each Settings tab fits about a screen.
import { useState, type ReactNode } from "react";
import { FileSheet } from "../ui/file-sheet";

/** A list of setting rows, one paper sheet. */
export function SettingsRows({ label, children }: { label: string; children: ReactNode }) {
  return <section className="settings-rows paper-stack" aria-label={label}>{children}</section>;
}

/** One setting as a row: its name and where it stands now; its controls open in a sheet over the page. */
export function SettingRow({ label, value, eyebrow, children }: { label: string; value: ReactNode; eyebrow?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <>
    <SettingRowButton label={label} value={value} onOpen={() => setOpen(true)} />
    <FileSheet open={open} onClose={() => setOpen(false)} title={label} eyebrow={eyebrow ? `Settings · ${eyebrow}` : "Settings"} className="settings-sheet">{children}</FileSheet>
  </>;
}

export function SettingRowButton({ label, value, onOpen }: { label: string; value: ReactNode; onOpen: () => void }) {
  return <button type="button" className="settings-row" onClick={onOpen} aria-haspopup="dialog"><b>{label}</b><span>{value}</span><i aria-hidden="true">›</i></button>;
}

/** One choice in a Settings choice grid: a pressed-state button with a label, a detail line and a check when chosen. */
export function SettingChoice({ label, detail, selected, onClick }: { label: string; detail: string; selected: boolean; onClick: () => void }) {
  return <button type="button" className={`settings-choice${selected ? " is-selected" : ""}`} aria-pressed={selected} onClick={onClick}><strong>{label}</strong><span>{detail}</span>{selected && <b aria-hidden="true">✓</b>}</button>;
}
