// The ten ideas the Ideas Lab prototypes (ideas-lab.html, dev only; docs/design/ideas-10/ideas.md). Plain data: the
// lab's header and the owner's gallery both read it. Every idea is original to Paper-Fu; the inspiration names the
// mechanism it borrows, never content.

export type IdeaId = "hiring" | "redo" | "numbers" | "pool" | "escalate" | "lost-found" | "temp-agency" | "exit-interview" | "rivalry" | "pay-grades";

export type Idea = {
  id: IdeaId; n: number; name: string; pitch: string; category: string;
  inspiration: string; mechanism: string; systems: string; size: "S" | "M" | "L";
  /** What the prototype really runs, and what it fakes. */
  prototype: string;
};

export const IDEAS: Idea[] = [
  {
    id: "hiring", n: 1, name: "Hiring Round", category: "Depth · replay value",
    pitch: "Draft a temp deck one résumé at a time, then fight until three hires or two warning slips.",
    inspiration: "Arena and cube drafts (pick one of three into a fresh deck) plus Super Auto Pets' wins-before-lives run shape.",
    mechanism: "Every pick is a small decision with a visible opportunity cost, and a fresh deck each time means the collection never gates fun. A wins/strikes finish line gives a clear goal without one loss ending everything.",
    systems: "Real catalog cards dealt into the deck through the engine's existing positions (deck extras), real seeded bouts on the Second Printing, Merit receipt at the end.",
    size: "M",
    prototype: "Real: pick one of three Second Printing cards eight times, then each bout is a real engine match with your picks shuffled into your deck. Faked: the reward numbers.",
  },
  {
    id: "redo", n: 2, name: "Redo the Meeting", category: "Depth · learning",
    pitch: "Scrub any finished bout, stop on the turn that went wrong, and take your seat back from there.",
    inspiration: "Fighting-game replay takeover (jump into a saved replay at any frame) and chess 'play from this position'.",
    mechanism: "Losing becomes a lesson you can act on right away. The exact same seed and position remove luck from the comparison, so the player learns what their choice changed.",
    systems: "EngineSession saves are setup plus decisions, so a takeover is the same save cut at decision N with your seat made human. Sensei's Review can point at the moment; Instant Replay already scrubs.",
    size: "S",
    prototype: "Real: a bot-vs-bot bout from a fixed seed, a scrubber over its decisions, and a genuine takeover where you pick from the engine's legal actions and the bot answers.",
  },
  {
    id: "numbers", n: 3, name: "Hit Your Numbers", category: "Fun mutator · score attack",
    pitch: "A score-attack shift: each quarter has a damage quota, and between quarters you pick a Perk that changes how damage is counted.",
    inspiration: "Luck be a Landlord's rising rent deadlines and Balatro's chips-times-multiplier scoring with ordered modifiers.",
    mechanism: "An outside clock creates tension without new enemies, and Perks turn your normal play into a scoring puzzle you plan backwards from the next deadline.",
    systems: "Any engine bout; scoring reads the engine's attack events (damage, zone, combos) after the fact, so the rules are untouched. Perks are scoring data, not rules.",
    size: "M",
    prototype: "Real: the damage per round comes from a real seeded bout. Faked: the Perks only re-count the score; there is no live mat in the prototype.",
  },
  {
    id: "pool", n: 4, name: "Office Pool", category: "Spectacle · social",
    pitch: "Fill in an eight-fighter bracket, then watch the engine settle it bout by bout.",
    inspiration: "Sports bracket pools and auto-battler spectating: picking winners makes watching other fights exciting.",
    mechanism: "Predictions give the player a stake in fights they do not play, teach the roster's matchups, and make a natural daily or weekly share.",
    systems: "Fighters from the roster, bouts played by the engine's bots (the same runner as Auto and Quick-file), Bulletin for the weekly bracket, the K.O. poster for the final.",
    size: "S",
    prototype: "Real: every bout in the bracket is a real seeded engine match. Faked: the floor's leaderboard.",
  },
  {
    id: "escalate", n: 5, name: "Escalate to HR", category: "Tension · PvP stakes",
    pitch: "Mid-bout, stamp an escalation memo to double the stakes; your opponent can sign it or take the meeting offline and settle now.",
    inspiration: "The doubling cube (backgammon) as used in modern card battlers: raise mid-match, opponent accepts or retreats.",
    mechanism: "It rewards reading the match, not just winning it. Retreating early is a skill, so losses can be cheap and bluffs are possible.",
    systems: "Sits on top of any duel: stakes are Merit or ladder points, decided by the result screen. The engine match is untouched; only the payout changes.",
    size: "M",
    prototype: "Real: a seeded bout you step through round by round with the real HP. Faked: the opponent's sign-or-fold choice is a simple HP-lead rule, and stakes are play money.",
  },
  {
    id: "lost-found", n: 6, name: "Lost & Found", category: "Collection · daily",
    pitch: "Once a day, a coworker's opened pack is shown face up, shuffled face down, and you claim one card blind.",
    inspiration: "Second-hand pack picks in collection games: see a real pull, then choose one from the shuffled backs.",
    mechanism: "It is a tiny, low-cost daily ritual with a visible jackpot. Seeing the cards first creates hope; the blind pick keeps it fair and quick.",
    systems: "Packs and series (the same seeded pack opener), collection, a daily seed like the Daily Bout. Claim slips cost a small stack of Lost & Found stamps earned by playing.",
    size: "S",
    prototype: "Real: card faces from the Second Printing catalog with real rarities. Faked: the pack is a seeded pick from the catalog, not the pack opener.",
  },
  {
    id: "temp-agency", n: 7, name: "Temp Agency", category: "Social · async",
    pitch: "Corporate Ladder floors are staffed by ghosts of other players' runs: their fighter, their deck and their nameplate.",
    inspiration: "Async ghost opponents in auto-battlers: fight a snapshot of another real player saved at the same point of their run.",
    mechanism: "It feels like PvP without waiting or matchmaking, and other players' odd builds keep runs from feeling samey. Beating a ghost sends its owner a little note.",
    systems: "A ghost is a fighter, a deck list and a name: exactly what positions and the Ladder bout already take. Needs a small cloud table (Supabase is already wired) for sharing.",
    size: "L",
    prototype: "Real: each ghost's deck is built from what a seeded engine bout's bot really bought, and fighting it is a real engine bout. Faked: the ghosts are local, not other players.",
  },
  {
    id: "exit-interview", n: 8, name: "Exit Interview", category: "Retention · collection",
    pitch: "When a run ends in a loss, file one 'Former Employee' memo built from your final deck; it can show up in a later run.",
    inspiration: "Roguelites that turn a lost run into a permanent card made from parts of the deck that died.",
    mechanism: "A loss still leaves something personal behind, which softens roguelite failure and gives later runs a story ('that's my old deck').",
    systems: "The Card Forge already composes a card from a cost, a stat line and an effect within caps; Story and the Ladder already deal extra cards into decks.",
    size: "M",
    prototype: "Real: the final deck is real Second Printing cards from a lost run's seed. Faked: the composed card is a preview; the Forge's validation and pricing would decide the real one.",
  },
  {
    id: "rivalry", n: 9, name: "Department Rivalry", category: "Social · community",
    pitch: "A two-week rivalry between two departments: pick a side, and every K.O. you land adds to your department's total on the Bulletin.",
    inspiration: "Community goals and faction festivals: everyone pushes one shared meter, split into two friendly sides.",
    mechanism: "Ordinary matches count toward something bigger, and a light team identity gives players a reason to come back without any power reward.",
    systems: "The weekly Bulletin, match filing (every K.O. is already filed), cosmetics for the winning side's stamp. Needs a cloud counter.",
    size: "M",
    prototype: "Real: your contribution comes from a real seeded bout's K.O. and damage. Faked: the floor totals are simulated.",
  },
  {
    id: "pay-grades", n: 10, name: "Pay Grades", category: "Depth · mastery",
    pitch: "Per fighter, climb ten pay grades; each grade adds one stacking burden, and the highest grade cleared is stamped on the Personnel File.",
    inspiration: "Roguelite ascension ladders: one numbered level at a time, each adding a single readable handicap.",
    mechanism: "Mastery shows as one number that keeps going up, and each step adds exactly one constraint, so it stays readable while adding depth without new content.",
    systems: "Every burden is a table setting the engine already takes: bot difficulty, starting HP and max HP through positions, and two existing house rules (Durability, Market Scramble). Personnel Files hold the grade.",
    size: "S",
    prototype: "Real: each grade's bout is a real engine match with that grade's burdens applied through positions and difficulty.",
  },
];

export const ideaById = (id: string | null) => IDEAS.find((idea) => idea.id === id) ?? IDEAS[0];
