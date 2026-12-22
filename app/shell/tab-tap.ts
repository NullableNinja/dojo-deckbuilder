// What a tap on a bottom tab does (app-feel H1, SN-127): on the tab you are under (its hub or a deeper page it owns),
// a page scrolled down goes back to its top first, as a phone app's tab does; at the top, or on another tab, it goes
// to the tab's hub.
export type TabTap = "scroll-to-top" | "go";

export const tabTap = (current: boolean, scrolledBy: number): TabTap => (current && scrolledBy > 0 ? "scroll-to-top" : "go");
