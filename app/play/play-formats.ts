// The four match formats Play deals, by id, and the name the top bar shows for each (docs/cleanup/lanes/lane-22.md,
// LP-6). Pure data: the routing (#play/<format>) and the shell's top bar read it without loading the Play page.

export const PLAY_FORMATS = ["quick-duel", "tag-team", "standard-clash", "boss-blitz"] as const;
export type PlayFormat = (typeof PLAY_FORMATS)[number];

/** Boss Blitz's series tab: Case Files lives there now (#play/boss-blitz/cases, decision M5). */
export type PlaySeriesTab = "cases";

const FORMAT_TITLES: Record<PlayFormat, string> = {
  "quick-duel": "Quick Duel",
  "tag-team": "Tag Team",
  "standard-clash": "Free-for-All",
  "boss-blitz": "Boss Blitz",
};

export const isPlayFormat = (value: unknown): value is PlayFormat => PLAY_FORMATS.includes(value as PlayFormat);

/** The top bar's name for a format (the Cases tab is still Boss Blitz: the tab says which). */
export const formatTitle = (format: PlayFormat) => FORMAT_TITLES[format];
