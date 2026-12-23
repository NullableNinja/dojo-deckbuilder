// One line that says who is playing a campaign right now (you, Autopilot or Standing Orders) and what happens next.
// `announce`: a screen reader hears only who is in control, when that changes ("Autopilot is in control."); the rest
// of the line stays on screen and in the reading order, but is not re-announced each time Auto resumes (A11Y-D27).
const OWNERS = {
  player: "You’re in control",
  autopilot: "Autopilot is in control",
  orders: "Standing Orders are in control",
} as const;

export function CampaignControlStatus({ owner, next, className, announce = false }: {
  owner: keyof typeof OWNERS; next: string; className?: string; announce?: boolean;
}) {
  if (!announce) return <p className={className}><b>{OWNERS[owner]}.</b> {next}</p>;
  return <p className={className}><b><span aria-live="polite">{OWNERS[owner]}.</span></b> {next}</p>;
}
