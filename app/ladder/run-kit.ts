// The run kit, app side: a thin adapter over engine/ladder/kit.mjs (types in engine/ladder/kit.d.mts), where what a
// roguelite run carries from bout to bout and the bookkeeping that changes it now live. Shared by the Corporate Ladder
// and Story Mode so the two never drift.
export * from "../../engine/ladder/kit.mjs";
