const OWNERS = {
  player: "You’re in control",
  autopilot: "Autopilot is in control",
  orders: "Standing Orders are in control",
} as const;

export function CampaignControlStatus({ owner, next, className, announce = false }: {
  owner: keyof typeof OWNERS; next: string; className?: string; announce?: boolean;
}) {
  return <p className={className} aria-live={announce ? "polite" : undefined}><b>{OWNERS[owner]}.</b> {next}</p>;
}
