// The chapters' table: Tempo, Locations and a balanced Market, in the printing the policy gives Story Mode chapters (the
// main printing, the Second: the printing app/story/story-package.ts sagaCatalog deals the run's cards from). The mat,
// Watch, Quick-file, the odds and the Auto floor check (scripts/story/auto-floor-env.mjs) all play this table. Its own
// module, so Node scripts can load it without the launch's app imports.
import { editionFor } from "../play/edition-policy.ts";
import { withEdition } from "../play/editions.ts";
import type { TableOptions } from "../mat/engine-session.ts";
import { SAGA_EVENT } from "./story-chapter.ts";

export const sagaTable = (): TableOptions => withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, editionFor(SAGA_EVENT));
