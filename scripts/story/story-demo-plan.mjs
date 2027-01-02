// The plan scripts/story/story-import.mjs builds the demo Story Package from: which campaign script each chapter is cut
// from, its opponents, its board (ring and wings, as tokens) and its objective. Content, not engine: everything here
// names IDs on purpose. Board tokens: `kind`, `kind*` (an objective space), `kind^` (it also deals an event when the peg
// passes it: a noticeboard), `story:<scene>`, `key:<flag>`, `door:<flag>`, `shortcut><tile>`. A chapter's `tornPage`
// is what a lost run still files on the Corkboard (its consolation; first drafts for the owner).

/**
 * Act I's arcs are cases (docs/story/rebuild-2026-12.md, decision 430): each is one hand-made board whose arc, chapter,
 * script, board and events files the writer owns, so the importer only places them in the Saga's order (and leaves their
 * fighters out of the Classic plan). The chapters they were cut from are kept, readable, in docs/story/archive/act-one.
 */
const caseArc = (id, protagonistId) => ({ id, authored: true, file: { protagonistId } });

export const DEMO = {
  package: {
    id: "act-one-invoices", title: "Every Fighter's Testimony", version: "0.1.0", schemaVersion: 1,
    saga: {
      acts: ["I"], arcs: ["arc-parry", "arc-bento", "arc-006", "arc-033", "arc-005"],
      // What players may play (owner, Dec 18): an act not listed here is coming soon (engine/story/availability.mjs).
      actStatus: { I: "live", II: "live", III: "live", IV: "live", V: "live" },
      // The Night Book page that closes an act (RT-P3): Ida's entry, at most four lines, each from the act's own cases.
      actPages: {
        I: {
          title: "Act I filed",
          lines: [
            "Entry. Four key cases closed. Every bill in them came from the office upstairs, under one old rule.",
            "The Licensing Board will hear it all here, in person, and this book is their record.",
            "Kept for the Board: the receipt for Gramma's jar of mustard, and a pay slip that says Foldwell.",
            "Next: two knocks from the equipment cage, every night at 2 a.m. I will start there.",
          ],
        },
        II: {
          title: "Act II filed",
          lines: [
            "Entry. Four key cases closed. Each friend was on file twice: as a person who pays, and as a thing to sell, clamp or reset.",
            "Kept for the Board: Davey's own word, C-07's stop card, the Rebooter's backup, and the paragraph Clip carried sealed all week.",
            "Sensei stood up and said he signed a roof agreement, unread. The front office says it has no original.",
            "Next: the slip upstairs that signs for the copier. I will start at the locked door at the top of our stairs.",
          ],
        },
        III: {
          title: "Act III filed",
          lines: [
            "Entry. Four key cases closed. One Saturday was sold three times, and the crews who swept up after it were never paid.",
            "Kept for the Board: a coat-check ticket, the last page of Pete's script, Val's dated counterfoil and a magician's envelope.",
            "The recording secretary walked out of the Tuesday with no date, read the Minutes, and told me to keep writing.",
            "Next: three staple holes on three papers, and no name under any of them. I will start with who buys what we file.",
          ],
        },
        IV: {
          title: "Act IV filed",
          lines: [
            "Entry. Two key cases closed. Every seller we met was the same seller, and every sale paid into one account.",
            "Kept for the Board: a salvage register, a crate of belts with names sewn in, and the Rebooter's log, now theirs.",
            "Upstairs offered me a better contract. I declined it, and told the Board this book is evidence.",
            "Next: what a seller like that wants with our dojo. I will start with what happens if the license lapses.",
          ],
        },
        V: {
          title: "Act V filed",
          lines: [
            "Entry. Six key cases closed. Originals outrank their copies, one name is one person, and a signature proves presence.",
            "Kept for the Board: a lobby photograph, a scorched page with a landlord's cut, and a floor plan of us as rentals.",
            "Under Clause 12 they win if the license lapses, so they kept failing our renewal. I filed it myself, by hand.",
            "Next: who wrote the insurer's report before the fight. I will start with the bell, and the man who rings it.",
          ],
        },
      },
    },
    credits: "Cut from the Act I campaign scripts (content/story/campaigns). Events, perks and Desk Items: first drafts for the owner.",
    aliases: { PARRY: "DDB-CHR-CORE-001", GRAMMA: "DDB-CHR-CORE-014", BENTO: "DDB-CHR-CORE-023", STEVE: "DDB-CHR-CORE-033" },
    renamed: {},
    curses: {
      inky: { label: "Inky", text: "Ink on the hands: 1 less Focus in your bouts until a rest.", bout: { seat: "you", focus: -1 } },
      itchy: { label: "Itchy", text: "The wrong gi: 1 less Focus in your bouts until a rest.", bout: { seat: "you", focus: -1 } },
      rude: { label: "Rude", text: "Word gets around: opponents start with 1 more HP until a rest.", bout: { seat: "opponent", hp: 1 } },
      caught: { label: "Caught", text: "The Sensei saw: opponents start with 2 more HP until a rest.", bout: { seat: "opponent", hp: 2 } },
    },
    rules: { levels: [6, 14, 24, 36, 50, 66, 84], xp: { lapBonus: 5 }, // Each lap's first dealt event is uncommon or better (SM2-070: no lap without one).
      pityAfter: 0,
      // Story Auto's real-engine win floors (docs/decisions/story-auto-floor.md; npm run story:auto-floor). Act III keeps
      // AT3-4: every routine bout and the boss at 85% or better; Act IV keeps the same (docs/decisions/story-act-four-outline.md).
      autoFloors: {
        fight: { mean: 0.85, min: 0.75 }, carbon: { mean: 0.8 }, elite: { mean: 0.7 }, boss: { mean: 0.75 },
        byAct: {
          III: { fight: { mean: 0.85, min: 0.85 }, boss: { mean: 0.85, min: 0.85 } },
          IV: { fight: { mean: 0.85, min: 0.85 }, boss: { mean: 0.85, min: 0.85 } },
          V: { fight: { mean: 0.85, min: 0.85 }, boss: { mean: 0.85, min: 0.85 } },
        },
      } },
  },
  acts: ["I"],
  arcs: [
    caseArc("arc-parry", "DDB-CHR-CORE-001"), caseArc("arc-bento", "DDB-CHR-CORE-023"), caseArc("arc-006", "DDB-CHR-CORE-006"),
    caseArc("arc-033", "DDB-CHR-CORE-033"), caseArc("arc-005", "DDB-CHR-CORE-005"),
    // Act II, case by case (S3): each goes live as it ships; the rest of the act stays coming soon.
    caseArc("arc-040", "DDB-CHR-CORE-040"), caseArc("arc-007", "DDB-CHR-CORE-007"), caseArc("arc-036", "DDB-CHR-CORE-036"), caseArc("arc-026", "DDB-CHR-CORE-026"),
    // Act III's key line comes before Act II's unplayed side cases (S4-1), as Act II's did after Act I (S3-7).
    caseArc("arc-002", "DDB-CHR-CORE-002"), caseArc("arc-028", "DDB-CHR-CORE-028"), caseArc("arc-039", "DDB-CHR-CORE-039"), caseArc("arc-025", "DDB-CHR-CORE-025"),
    // Act IV's key line follows Act III's (AT4-5), before the unplayed side cases.
    caseArc("arc-015", "DDB-CHR-CORE-015"), caseArc("arc-034", "DDB-CHR-CORE-034"),
    caseArc("arc-031", "DDB-CHR-CORE-031"), caseArc("arc-037", "DDB-CHR-CORE-037"), caseArc("arc-012", "DDB-CHR-CORE-012"), caseArc("arc-019", "DDB-CHR-CORE-019"), caseArc("arc-018", "DDB-CHR-CORE-018"),
    // Act III's side cases follow Act II's, one per PR (S4-6 on).
    caseArc("arc-009", "DDB-CHR-CORE-009"), caseArc("arc-041", "DDB-CHR-CORE-041"), caseArc("arc-013", "DDB-CHR-CORE-013"), caseArc("arc-024", "DDB-CHR-CORE-024"),
    // Act IV's side cases (S5-5), after Act III's.
    caseArc("arc-032", "DDB-CHR-CORE-032"), caseArc("arc-035", "DDB-CHR-CORE-035"), caseArc("arc-011", "DDB-CHR-CORE-011"), caseArc("arc-029", "DDB-CHR-CORE-029"),
    // Act V's key line, case by case (S6; docs/decisions/story-act-five-outline.md AV5-4).
    caseArc("arc-021", "DDB-CHR-CORE-021"), caseArc("arc-004", "DDB-CHR-CORE-004"), caseArc("arc-003", "DDB-CHR-CORE-003"),
    caseArc("arc-016", "DDB-CHR-CORE-016"), caseArc("arc-010", "DDB-CHR-CORE-010"), caseArc("arc-038", "DDB-CHR-CORE-038"),
    // Act V's side cases (S6-6), after its key line.
    caseArc("arc-027", "DDB-CHR-CORE-027"), caseArc("arc-022", "DDB-CHR-CORE-022"),
  ],
};
