// The media query for a phone held sideways, as the mat's sideways sheets and hand use it
// (docs/decisions/sideways-hand-sheets.md). The stylesheets write the same query: phone-mat.css, choice-dialog.css and
// card-inspector.css. tests/mat/sideways-hand-sheets.test.mjs keeps them equal. The width cap keeps tablets out:
// Mat-2 owns their layout (tablet-mat.css).
export const SIDEWAYS_PHONE_QUERY = "(orientation: landscape) and (max-height: 520px) and (max-width: 1099px)";
