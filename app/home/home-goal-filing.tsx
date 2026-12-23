// The goal line's Gold Stars check (app/home/filing-goal.ts), in its own chunk: it reads the workshop, so Home loads it
// after painting and shows the nearest goal meanwhile. Also gives "What's ahead" its "Gold Stars to spend" row.
import { useMemo, type ReactNode } from "react";
import { useCareer } from "../career/use-career";
import { sealsFor, type Personnel } from "../career/personnel.ts";
import { usePersonnel } from "../career/use-personnel.ts";
import { stampWallet } from "../forge/workshop.ts";
import { useWorkshop } from "../forge/workshop-store";
import { fighterName } from "../today/daily-roster";
import type { SiteRoute } from "../shell/routing";
import { goldStarCount, goldStarGoals, type FilingFighter } from "./filing-goal.ts";
import type { HomeGoal } from "./next-goal.ts";

/** The fighters on file, most played first, with the seals each has earned. */
function filingFighters(personnel: Personnel): FilingFighter[] {
  return Object.entries(personnel.fighters).sort(([, left], [, right]) => right.matches - left.matches)
    .map(([id, record]) => ({ id, name: fighterName(id), seals: new Set(sealsFor(record).filter((seal) => seal.earned).map((seal) => seal.id)) }));
}

/** The level ready to file, as a goal (null when none, or when its page is still closed), and the Gold Stars to spend. */
export function useGoldStarGoals(opens: (route: SiteRoute) => boolean): { filing: HomeGoal | null; stars: HomeGoal | null } {
  const { state } = useCareer();
  const workshop = useWorkshop();
  const personnel = usePersonnel();
  return useMemo(() => {
    const wallet = stampWallet(workshop, state);
    const { filing: ready, spendable } = goldStarGoals(workshop, wallet, filingFighters(personnel));
    const filing = ready && opens(ready.route) ? ready : null;
    const forge: SiteRoute = { page: "forge" };
    // A ready fighter's earmarked stars are spendable only where their filing is open to the player.
    const count = filing ? spendable : wallet.balance;
    const stars = count > 0 && (filing || opens(forge))
      ? { id: "stars", label: `${goldStarCount(count)} to spend`, detail: filing?.detail ?? "On a fighter's level or a card", fraction: 1, route: filing?.route ?? forge }
      : null;
    return { filing, stars };
  }, [workshop, state, personnel, opens]);
}

/** The goal line with a level ready to file in place of the nearest goal; the nearest goal otherwise. */
export default function FilingGoalLine({ goal, opens, render }: { goal: HomeGoal; opens: (route: SiteRoute) => boolean; render: (goal: HomeGoal) => ReactNode }) {
  const { filing } = useGoldStarGoals(opens);
  return render(filing ?? goal);
}
