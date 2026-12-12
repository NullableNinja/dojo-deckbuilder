// The plan scripts/story/story-import.mjs builds the demo Story Package from: which campaign script each chapter is cut
// from, its opponents, its board (ring and wings, as tokens) and its objective. Content, not engine: everything here
// names IDs on purpose. Board tokens: `kind`, `kind*` (an objective space), `kind^` (it also deals an event when the peg
// passes it: a noticeboard), `story:<scene>`, `key:<flag>`, `door:<flag>`, `shortcut><tile>`. A chapter's `tornPage`
// is what a lost run still files on the Corkboard (its consolation; first drafts for the owner).

const GOLD_STARS = (amount) => [{ kind: "forgeMaterial", id: "gold-star", amount, for: "protagonist" }];

const parry = {
  id: "arc-parry", act: "I", difficulty: "student",
  file: {
    id: "arc-parry", title: "The Last Clean Casserole Dish", protagonistId: "DDB-CHR-CORE-001", protagonistTags: ["domestic", "kitchen"], act: "I",
    cover: "covers/arc-parry", tease: "Mrs. Parry has come to collect her dish.", opensAfter: null, introducedIn: null,
    chapters: ["parry-1", "parry-2", "parry-3", "parry-4"],
    next: [{ arcId: "arc-bento", when: { arcComplete: "arc-parry" }, chapterId: "bento-1", scene: "bento-1.crossed", stamp: "Crossed Paths", tease: "Same lunch rush. His side of it." }],
    keepsake: { offer: 3 }, rewards: { onComplete: GOLD_STARS(6) },
  },
  chapters: [
    {
      id: "parry-1", noticeboard: "Sign-up sheet by the mats", tornPage: { id: "torn-parry-1-dish", title: "The Dish, Itemized", text: "A page torn from a ledger: 'One casserole dish, orange, with lid. Lid: on loan.' The loan has no end date." }, title: "The Dish", campaign: "DDB-CHR-CORE-001", node: "001-chapter-1", withOpening: true, backdrop: "break-room-sink",
      titleCard: "campaigns/001/001-chapter-1", cast: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-014"],
      fights: ["DDB-CHR-CORE-012", "DDB-CHR-CORE-029"], elite: "DDB-CHR-CORE-006", boss: "DDB-CHR-CORE-014",
      // The first chapter is gentle (the owner, Dec 11: stuck on hard early fights): its elite and boss play at the
      // lowest difficulty, so a weak player wins it about four times in five.
      eliteDifficulty: "student", bossDifficulty: "student",
      objective: { kind: "collect", count: 3, label: "Take three witness statements", reward: [{ kind: "deskItem.add", offer: 2 }] },
      mutations: [
        { onLap: 2, label: "A spare table appears by the hatch", effects: [{ kind: "board.plant", tileKind: "treasure", ahead: [3, 9] }] },
        { onLap: 3, label: "Someone has put the kettle on", effects: [{ kind: "board.plant", tileKind: "rest", ahead: [1, 4] }] },
      ],
      choices: {
        "parry-1.open": { id: "c1", kind: "choice", prompt: "What does Parry promise Gramma?", options: [
          { label: "To stand back and let Steve fall", effects: [{ kind: "flag.set", flag: "arc.parry-stands-back" }, { kind: "xp", amount: 3 }] },
          { label: "Nothing, yet", effects: [{ kind: "flag.set", flag: "arc.parry-hovering" }, { kind: "focus", amount: 1 }] },
        ] },
      },
      // Hand-authored: chapters/parry-1/board.json is the designer's file (cut from this plan, then given its tube).
      board: {
        topology: "hand",
        ring: ["start", "boss-gate", "event", "witness*", "bout", "story:open", "event^", "crossroads", "treasure", "shortcut>t14", "hazard", "bout", "event", "shop", "witness*", "story:mid", "event^", "rest", "bout", "event", "treasure", "story:pre-boss", "rest", "event"],
        wings: [{ at: 7, rejoin: 11, theme: "dojo", label: "The practice mats", tiles: ["event", "elite", "witness*", "training", "treasure"] }],
      },
    },
    {
      id: "parry-2", noticeboard: "Canteen noticeboard", tornPage: { id: "torn-parry-2-terminal", title: "Purchase Not Found", text: "Half a terminal printout: 'MEAL RECEIVED. PURCHASE NOT FOUND. PLEASE SEE STAFF.' Someone has underlined 'staff' twice." }, title: "The Terminal", campaign: "DDB-CHR-CORE-001", node: "001-chapter-2", backdrop: "canteen-tray-return-conveyor",
      titleCard: "campaigns/001/001-chapter-2", cast: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-023"], retells: ["EVT-17"],
      fights: ["DDB-CHR-CORE-029", "DDB-CHR-CORE-005"], elite: "DDB-CHR-CORE-014", boss: "DDB-CHR-CORE-023",
      objective: { kind: "key", count: 3, label: "Find the archive key, then two invoices behind its door", reward: [{ kind: "token.add", token: "reroll" }, { kind: "maxHp", amount: 3 }] },
      mutations: [{ onLap: 2, label: "The canteen restocks", effects: [{ kind: "board.plant", tileKind: "shop", ahead: [2, 8] }] }],
      // World Changes (framework §1.3). DRAFT COPY: the writers' pass replaces the headline and body.
      worldChanges: [{
        id: "wc-invoices-everywhere", when: "win",
        bulletin: { headline: "WX-19 invoices are now issued Department-wide.", body: "Draft: after the terminal business, every desk has a stack of WX-19s. The cubicle maze is papered with them." },
        effects: [
          { kind: "flag.set", flag: "world.wx19-everywhere" },
          { kind: "location.variant", location: "office-cubicle-maze", variant: "invoices-taped" },
          { kind: "jobBoard.add", contracts: ["job-world-wx19-refund"], flag: "world.wx19-everywhere" },
          { kind: "home.pin" },
          { kind: "banter.add", lines: ["world-wx19-parry-1", "world-wx19-bento-1", "world-wx19-steve-1"], flag: "world.wx19-everywhere" },
        ],
      }],
      // A figure-8: the lower lobe climbs to the hub at the middle, the loop goes round the upper lobe (the canteen) and
      // comes back down past the hub; the hub's wing cuts up through the middle of the upper lobe, the records room sits in
      // the lower lobe.
      board: {
        topology: "figure-8",
        ring: ["start", "boss-gate", "event", "crossroads", "key:run.archive-key*", "bout", "story:open", "crossroads", "event^", "hazard", "treasure", "event", "witness", "bout", "rest", "event", "shop", "story:mid", "event", "shortcut>t22", "event", "rest", "bout", "story:pre-boss", "event^", "treasure"],
        wings: [
          { at: 3, rejoin: 6, theme: "archive", label: "The records room", toward: [40, 76], tiles: ["door:run.archive-key", "witness*", "elite", "witness*"] },
          { at: 7, rejoin: 12, theme: "canteen", label: "The service corridor", via: [[56, 30], [48, 18]], tiles: ["event", "rest", "treasure", "event"] },
        ],
      },
    },
    {
      id: "parry-3", noticeboard: "Class noticeboard", tornPage: { id: "torn-parry-3-register", title: "The Register's Corner", text: "One corner of the Falling Class register: twelve names, eleven ticks. Beside Parry's, in pencil: 'caught everyone.'" }, title: "Falling Class", campaign: "DDB-CHR-CORE-001", node: "001-chapter-3", backdrop: "first-aid-certification-classroom",
      titleCard: "campaigns/001/001-chapter-3", cast: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-033"],
      fights: ["DDB-CHR-CORE-012", "DDB-CHR-CORE-005"], elite: "DDB-CHR-CORE-023", boss: "DDB-CHR-CORE-033",
      objective: { kind: "exact", count: 1, label: "Land exactly on the Front Desk", reward: [{ kind: "card.add", pool: "market", offer: 3 }] },
      mutations: [{ onLap: 2, label: "The mats are rolled out again", effects: [{ kind: "board.plant", tileKind: "training", ahead: [2, 6] }] }],
      // DRAFT COPY: the writers' pass replaces the headline and body.
      worldChanges: [{
        id: "wc-falling-class-audit", when: "win",
        bulletin: { headline: "Falling Class is now audited.", body: "Draft: someone has asked who signed the Falling Class register. The Corporate Ladder has a new stop about it." },
        effects: [
          { kind: "flag.set", flag: "world.falling-class-audit" },
          { kind: "ladder.eventAdd", events: ["world-falling-class-audit"], flag: "world.falling-class-audit" },
          { kind: "banter.add", lines: ["world-audit-gramma-1", "world-audit-parry-1", "world-audit-steve-1"], flag: "world.falling-class-audit" },
        ],
      }],
      // Two loops: one tall loop round the hall, crossed by the corridor, so the class downstairs and the first-aid room
      // upstairs are each a loop; the corridor skips the upstairs.
      board: {
        topology: "two-loops",
        ring: ["start!", "boss-gate", "event", "bout", "story:open", "treasure", "event^", "hazard", "event", "crossroads", "witness", "rest", "bout", "event", "shop", "treasure", "event^", "witness", "event", "rest", "event", "story:mid", "crossroads", "shortcut>t26", "rest", "event", "bout", "story:pre-boss", "event", "witness"],
        wings: [
          { at: 9, rejoin: 21, theme: "archive", label: "The corridor", via: [], tiles: ["event", "witness", "hazard", "event", "rest"] },
          { at: 22, rejoin: 26, theme: "dojo", label: "The practice mats", toward: [66, 64], tiles: ["event", "elite", "training", "rest"] },
        ],
      },
    },
    {
      id: "parry-4", noticeboard: "Front desk corkboard", tornPage: { id: "torn-parry-4-chair", title: "A Seating Plan", text: "A seating plan on a napkin. Three places drawn. A fourth, smaller, in different ink: 'one more chair.'" }, title: "One More Chair", campaign: "DDB-CHR-CORE-001", node: null, canonId: "ending", backdrop: "night-shift-reception-kiosk",
      cast: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-014"], fights: ["DDB-CHR-CORE-029", "DDB-CHR-CORE-012"], elite: "DDB-CHR-CORE-033", boss: "DDB-CHR-CORE-014",
      defeat: [{ kind: "narration", delivery: "night_book", text: "Entry. Mrs. Gramma kept the lid another night. Mrs. Parry set the extra chair anyway." }],
      objective: { kind: "collect", count: 3, label: "Set three places at the table", reward: [{ kind: "hp", amount: "full" }, { kind: "deskItem.add", offer: 2 }] },
      mutations: [{ onLap: 2, label: "Dinner is nearly ready", effects: [{ kind: "board.plant", tileKind: "rest", ahead: [2, 8] }] }],
      pinnedLabel: "Grudge match at the hatch",
      // A ladder of switchbacks up the board and a lane back down; two rungs climb a row early.
      board: {
        topology: "switchback",
        ring: ["start", "boss-gate", "story:open", "event", "bout", "crossroads", "event^", "rest", "witness*", "event", "crossroads", "bout", "treasure", "event", "hazard", "witness", "shop", "event", "shortcut>t22", "rest", "event", "treasure", "story:mid", "bout@DDB-CHR-CORE-005", "story:pre-boss", "event^"],
        wings: [
          { at: 5, rejoin: 11, theme: "kitchen", label: "Parry's kitchen stairs", via: [[70.7, 55], [70.5, 46]], tiles: ["witness*", "treasure"] },
          { at: 10, rejoin: 16, theme: "front-desk", label: "The front desk stairs", via: [[49.6, 28], [49.3, 19]], tiles: ["elite", "witness*"] },
        ],
      },
    },
  ],
};

const bento = {
  id: "arc-bento", act: "I", difficulty: "student",
  file: {
    id: "arc-bento", title: "The Lunch Rush of Doom", protagonistId: "DDB-CHR-CORE-023", protagonistTags: ["domestic", "kitchen"], act: "I",
    cover: "covers/arc-bento", tease: "Bento has asked for a receipt for a dumpling.", opensAfter: { arcComplete: "arc-parry" },
    introducedIn: { chapterId: "parry-2", scene: "parry-2.open" },
    chapters: ["bento-1", "bento-2", "bento-3", "bento-4"], next: [], keepsake: { offer: 3 }, rewards: { onComplete: GOLD_STARS(6) },
  },
  chapters: [
    {
      id: "bento-1", noticeboard: "Queue noticeboard", tornPage: { id: "torn-bento-1-stub", title: "Till Roll Stub", text: "A till roll stub: 'DUMPLING x1. PAID: thanks.' The terminal has flagged the payment method for review." }, title: "Crossed Paths", campaign: "DDB-CHR-CORE-023", node: "023-chapter-1", backdrop: "canteen-tray-return-conveyor",
      titleCard: "campaigns/023/023-chapter-1", cast: ["DDB-CHR-CORE-023", "DDB-CHR-CORE-001"], retells: ["EVT-17"],
      fights: ["DDB-CHR-CORE-012", "DDB-CHR-CORE-029"], elite: "DDB-CHR-CORE-005", boss: "DDB-CHR-CORE-001",
      // The perspective switch Parry's arc hands over with (arc-parry next[].scene): the same afternoon, his side.
      scenes: {
        "bento-1.crossed": { extra: { stamp: "Crossed Paths" }, boxes: [
          { kind: "narration", delivery: "narrator_caption", text: "Crossed Paths. The same afternoon, the same canteen, the other side of the counter." },
          { kind: "action", text: "The terminal beeps. Master Bento Blitz looks up from a tray of dumplings." },
          { kind: "dialogue", speakerId: "DDB-CHR-CORE-023", text: "A customer is paying with a casserole dish. I will need a receipt for a dumpling." },
          { kind: "narration", delivery: "night_book", text: "Entry. Mrs. Parry's afternoon, filed. Master Bento's begins at the same minute." },
        ] },
      },
      objective: { kind: "collect", count: 3, label: "Feed three people before the rush", reward: [{ kind: "maxHp", amount: 4 }, { kind: "token.add", token: "nudge", amount: 2 }] },
      mutations: [{ onLap: 2, label: "The lunch rush begins", effects: [{ kind: "board.plant", tileKind: "hazard", ahead: [3, 8] }, { kind: "board.plant", tileKind: "treasure", ahead: [2, 6] }] }],
      board: {
        topology: "hub-spokes",
        ring: ["start", "boss-gate", "event", "bout", "witness*", "story:open", "crossroads", "event", "hazard", "shortcut>t12", "bout", "treasure", "event^", "story:mid", "crossroads", "event", "shop", "rest", "bout", "event^", "hazard", "story:pre-boss", "rest", "event"],
        wings: [
          { at: 6, rejoin: 10, theme: "kitchen", label: "The serving hatch", tiles: ["witness*", "rest", "event", "treasure"] },
          { at: 14, rejoin: 18, theme: "front-desk", label: "The front desk queue", tiles: ["event", "elite", "witness*", "shop"] },
        ],
      },
    },
    // Chapters 2-4 are cut from Bento's v1 campaign (chapter 2, chapter 3 and its ending) with generated boards. Copy
    // invented here starts with "Draft:" (Torn Pages, the goal); the writers' package replaces them (docs/story/story-package-guide.md).
    {
      id: "bento-2", noticeboard: "Kitchen noticeboard", tornPage: { id: "torn-bento-2-envelope", title: "A Sponsor's Envelope", text: "Draft: an unopened sponsor envelope, singed at one corner. Broski says it was like that when he got it." }, title: "The Cool Lunch", campaign: "DDB-CHR-CORE-023", node: "023-chapter-2", backdrop: "canteen-tray-return-conveyor",
      titleCard: "campaigns/023/023-chapter-2", cast: ["DDB-CHR-CORE-023", "DDB-CHR-CORE-012"],
      fights: ["DDB-CHR-CORE-029", "DDB-CHR-CORE-005"], elite: "DDB-CHR-CORE-033", boss: "DDB-CHR-CORE-012",
      objective: { kind: "collect", count: 3, label: "Draft: take three temperature readings", reward: [{ kind: "maxHp", amount: 3 }, { kind: "token.add", token: "reroll" }] },
      mutations: [{ onLap: 2, label: "The hob is turned up", effects: [{ kind: "board.plant", tileKind: "hazard", ahead: [2, 7] }] }],
      board: {
        topology: "ring-wings",
        ring: ["start", "boss-gate", "event", "witness*", "bout", "story:open", "event^", "crossroads", "treasure", "shortcut>t14", "hazard", "bout", "event", "shop", "witness*", "story:mid", "event^", "rest", "bout", "event", "treasure", "story:pre-boss", "rest", "event"],
        wings: [{ at: 7, rejoin: 11, theme: "kitchen", label: "The hot line", tiles: ["event", "elite", "witness*", "training", "treasure"] }],
      },
    },
    {
      id: "bento-3", noticeboard: "Queue noticeboard", tornPage: { id: "torn-bento-3-recipe", title: "Recipe Card, Classified", text: "Draft: a recipe card stamped CLASSIFIED. Under the stamp: rice, water, patience, and 'feed whoever is in front of you.'" }, title: "The Last Free Serving", campaign: "DDB-CHR-CORE-023", node: "023-chapter-3", backdrop: "canteen-tray-return-conveyor",
      titleCard: "campaigns/023/023-chapter-3", cast: ["DDB-CHR-CORE-023", "DDB-CHR-CORE-001"],
      fights: ["DDB-CHR-CORE-012", "DDB-CHR-CORE-029"], elite: "DDB-CHR-CORE-014", boss: "DDB-CHR-CORE-001",
      objective: { kind: "key", count: 3, label: "Draft: find the recipe box key, then two receipts behind its door", reward: [{ kind: "deskItem.add", offer: 2 }] },
      mutations: [{ onLap: 2, label: "The queue reaches the door", effects: [{ kind: "board.plant", tileKind: "event", ahead: [2, 8] }] }],
      board: {
        topology: "figure-8",
        ring: ["start", "boss-gate", "event", "crossroads", "key:run.recipe-key*", "bout", "story:open", "crossroads", "event^", "hazard", "treasure", "event", "witness", "bout", "rest", "event", "shop", "story:mid", "event", "shortcut>t22", "event", "rest", "bout", "story:pre-boss", "event^", "treasure"],
        wings: [
          { at: 3, rejoin: 6, theme: "archive", label: "The recipe cupboard", toward: [40, 76], tiles: ["door:run.recipe-key", "witness*", "elite", "witness*"] },
          { at: 7, rejoin: 12, theme: "front-desk", label: "The donation jar line", via: [[56, 30], [48, 18]], tiles: ["event", "rest", "treasure", "event"] },
        ],
      },
    },
    {
      id: "bento-4", noticeboard: "Staff room corkboard", tornPage: { id: "torn-bento-4-receipt", title: "The First FREE Receipt", text: "Draft: a receipt marked FREE, the first of the night. Bento meant to frame it. This one is the spare." }, title: "Three Staff", campaign: "DDB-CHR-CORE-023", node: null, canonId: "bento-ending", backdrop: "canteen-tray-return-conveyor",
      cast: ["DDB-CHR-CORE-023", "DDB-CHR-CORE-006"], fights: ["DDB-CHR-CORE-005", "DDB-CHR-CORE-033"], elite: "DDB-CHR-CORE-014", boss: "DDB-CHR-CORE-006",
      defeat: [{ kind: "narration", delivery: "night_book", text: "Entry. The fine print held another night. Mr. Bento washed every pot anyway." }],
      objective: { kind: "collect", count: 3, label: "Draft: hire three staff before closing", reward: [{ kind: "hp", amount: "full" }, { kind: "deskItem.add", offer: 2 }] },
      mutations: [{ onLap: 2, label: "Closing time is called", effects: [{ kind: "board.plant", tileKind: "rest", ahead: [2, 8] }] }],
      board: {
        topology: "two-loops",
        ring: ["start!", "boss-gate", "event", "bout", "story:open", "treasure", "event^", "hazard", "event", "crossroads", "witness*", "rest", "bout", "event", "shop", "treasure", "event^", "witness*", "event", "rest", "event", "story:mid", "crossroads", "shortcut>t26", "rest", "event", "bout", "story:pre-boss", "event", "witness"],
        wings: [
          { at: 9, rejoin: 21, theme: "kitchen", label: "The back kitchen", via: [], tiles: ["event", "witness", "hazard", "event", "rest"] },
          { at: 22, rejoin: 26, theme: "front-desk", label: "The till", toward: [66, 64], tiles: ["event", "elite", "training", "rest"] },
        ],
      },
    },
  ],
};

export const DEMO = {
  package: {
    id: "act-one-invoices", title: "Every Fighter's Testimony", version: "0.1.0", schemaVersion: 1,
    saga: { acts: ["I"], arcs: ["arc-parry", "arc-bento"] },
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
      pityAfter: 0 },
  },
  acts: ["I"],
  arcs: [parry, bento],
};
