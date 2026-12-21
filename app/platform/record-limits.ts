// The size the save path allows one record (a save file or code is refused past it, app/platform/profile-bundle.ts),
// shared so every place that stores a whole record's text holds it to the same limit.

/** The longest text one record may hold, in characters. */
export const RECORD_MAX_CHARS = 4_000_000;
