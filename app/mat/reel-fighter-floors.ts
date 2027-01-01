// The least height the bout reel's shorter fighter stands, at each screen the reel is checked at (UX desk, PR 700).
// One table, read by the reel itself (useStageRoom keeps the upright floor, folding the trailing row before it gives
// way) and by scripts/check/reel-finish-check.mjs, so the two can never drift. Upright from 360 wide it is 200px; the
// 320-wide phones keep 87; elsewhere the reel never stands its fighters shorter than before #671.
export const REEL_FIGHTER_FLOORS: Record<string, number> = {
  "320x568": 87, "360x640": 200, "360x800": 200, "390x844": 200, "412x915": 200,
  "844x390": 146, "932x430": 161, "1024x510": 170, "820x1180": 250, "1180x820": 230, "1440x900": 250,
};

/** Upright, the floor the reel keeps for a phone this wide: the 360-wide phones' below 360, the 320 phones' under it. */
export function uprightFighterFloor(width: number): number {
  return width < 360 ? REEL_FIGHTER_FLOORS["320x568"] : REEL_FIGHTER_FLOORS["360x640"];
}
