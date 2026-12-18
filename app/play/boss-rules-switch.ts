// Whether Bosses V3 is live (content/bosses/v3/roster.json `live`), on its own so the Play page can read it without
// loading the V3 encounters: they load with app/play/boss-rules.ts only when a V3 ladder is dealt.
import roster from "../../content/bosses/v3/roster.json" with { type: "json" };

/** Whether new Boss Blitz setups deal Bosses V3. */
export const V3_LIVE = (roster as { live?: unknown }).live === true;
