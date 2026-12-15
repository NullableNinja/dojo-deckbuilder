import { Suspense } from "react";
import { serializeRoute } from "../shell/routing";
import { contractOver, contractStatus, hiresOf, type TempContract } from "../../engine/ladder/temp-contract.mjs";
import { RUN_STARTS, type LadderVariant, type RunStartProps } from "./run-starts";
import type { FieldRun } from "./ladder-run";

const address = (variant: LadderVariant) => serializeRoute({ page: "fieldtest", view: variant === "climb" ? undefined : variant });

function hiringProgress(contract: TempContract) {
  if (contractOver(contract)) return "Review result";
  if (contractStatus(contract) === "drafting") return `Resume draft · ${contract.draft.picks.length}/${contract.draft.rules.picks} picks`;
  return `Resume interviews · ${hiresOf(contract)}/${contract.draft.rules.winsNeeded} hires`;
}

export function RunStartPanel({ variant, hiring, run, ...props }: RunStartProps & { variant: LadderVariant; hiring: TempContract | null; run: FieldRun | null }) {
  const selected = RUN_STARTS.find((start) => start.variant === variant)!;
  const Panel = selected.Panel;
  const resumeClimb = run ? run.payGrade ? `Resume Grade ${run.payGrade} climb` : "Resume current climb" : "";
  return <>
    <nav className="field-variants" aria-label="Corporate Ladder play options">
      {RUN_STARTS.map((start) => <a key={start.id} href={address(start.variant)} aria-current={variant === start.variant ? "page" : undefined}>
        <b>{start.title}</b><small>{start.variant === "hiring" && hiring ? hiringProgress(hiring) : start.variant === "climb" && run ? resumeClimb : start.requirement}</small>
      </a>)}
    </nav>
    {variant === "pay-grades" && run ? <section className="field-variant-locked" aria-labelledby="field-variant-locked-title">
      <h2 id="field-variant-locked-title">Your climb is still on the desk</h2>
      <p>Finish your run or leave it from its own screen before starting another climb.</p>
      <a className="button primary" href={address("climb")}>{resumeClimb}</a>
    </section> : <Suspense fallback={<p className="mat-loading paper-stack" role="status">Opening {selected.title}…</p>}>
      <Panel key={selected.id} {...props} />
    </Suspense>}
  </>;
}

export function HiringReturn({ contract }: { contract: TempContract | null }) {
  return <p className="field-hiring-return"><a className="button ghost" href={address("hiring")}>{contract ? hiringProgress(contract) : "Open the Hiring Round"}</a></p>;
}
