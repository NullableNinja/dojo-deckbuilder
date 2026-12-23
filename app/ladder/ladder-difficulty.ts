// The Ladder's names for an opponent's difficulty (the engine's ids: student, certified, master), as its screens say
// them: the hiring contract's bout line and the bout panel's "Already at the top level" note.
const DIFFICULTY_NAMES: Record<string, string> = { student: "Student", certified: "Certified", master: "Master" };

/** A difficulty's display name ("Master" for master); an id with no name shows as itself. */
export const difficultyName = (difficulty: string) => DIFFICULTY_NAMES[difficulty] ?? difficulty;
