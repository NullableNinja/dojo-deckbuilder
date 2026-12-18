// The #play desk's own settings: the opponent's difficulty, the table switches, motion and the chosen house rules, with
// their defaults. Stored on this device under ddb-field-settings (app/play/play-setup.tsx reads and writes it).

export type Difficulty = "student" | "certified" | "master";
export type MotionMode = "full" | "reduced" | "off";
export type HouseSettings = { tempo: boolean; locations: boolean; guided: boolean; balancedMarket: boolean; difficulty: Difficulty; motion: MotionMode; houseRuleIds: string[]; basicTable?: boolean; difficultyPicked?: boolean };

export const DEFAULT_SETTINGS: HouseSettings = { tempo: true, locations: true, guided: true, balancedMarket: true, difficulty: "certified", motion: "full", houseRuleIds: [], basicTable: true };

export const DIFFICULTIES: Record<Difficulty, { label: string; eyebrow: string; detail: string }> = {
  student: { label: "Student", eyebrow: "Learn the mat", detail: "A shorter duel with a less ruthless opponent." },
  certified: { label: "Certified", eyebrow: "Core test", detail: "This opponent blocks efficiently, reacts to openings, and buys cards for a balanced deck." },
  master: { label: "Grandmaster", eyebrow: "Bad decision", detail: "More HP, sharper stats, and no sympathy from the clipboard." },
};
