// "Before you go" opens from the Field Agent menu, which lives in the app shell, while the sheet itself loads lazily
// with the "While you were out" lane (app/career/away-lane.tsx). The shell only dispatches this event, so it imports nothing
// heavy; the lane listens for it.
export const BEFORE_YOU_GO_EVENT = "paper-fu:before-you-go";
export const openBeforeYouGo = () => window.dispatchEvent(new Event(BEFORE_YOU_GO_EVENT));
