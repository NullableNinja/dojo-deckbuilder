// The Corporate Ladder's run-start panel: shown while no run is on, it lays out every registered run start
// (app/ladder/run-starts.ts) in order.
import { RUN_STARTS, type RunStartProps } from "./run-starts";

export function RunStartPanel(props: RunStartProps) {
  return <>{RUN_STARTS.map(({ id, Panel }) => <Panel key={id} {...props} />)}</>;
}
