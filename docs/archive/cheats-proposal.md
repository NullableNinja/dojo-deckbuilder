# Cheats: proposal (not built)

Owner request: players earn one-time-use **cheats** as they level up and use them in battle, within limits.
This is a proposal to choose from. Nothing here is built.

## The fiction: "Under the Table"

The Department certifies fighters. Cheats are **contraband**: an envelope taped under the mat. They fit the
paper-and-bureaucracy world. Using one stamps the match receipt **IRREGULARITY NOTED**.

## How it works (recommended)

| Question | Recommendation | Why |
|---|---|---|
| How do you earn them? | Each **Clearance Level** unlocks a new cheat and adds **1 charge** of it. A **Boss** win adds 1 random charge. | It ties cheats to the progression you already have, and Bosses become worth farming. |
| Are they used up? | Yes. A charge is spent when used, and the cheat stays unlocked. You can hold at most **3 charges** of each. | This is the "one-time use" in the request. The cap stops hoarding. |
| How many per match? | Pack **1** cheat before the match (from the setup screen). At Clearance Level 6 and above, you can pack **2**. You can use each one **once**. | It stays a spice, not a strategy. |
| When can you use it? | On **your own turn**, during Initiate or Yell, and not while a decision is open. | It never interrupts the opponent's play and never stacks on a reaction window. |
| What does it cost? | The match pays **25% less merit** and the receipt is stamped. A win still counts. | It is a fair trade, and honest wins stay worth more. |
| Where does it apply? | Quick Duel, Boss Blitz and Tag Team. Never in online play, and never in the internal Test Arena. | |
| Does the computer cheat? | **Bosses only.** Each Boss has one signature cheat it uses once (shown on its dossier). | Bosses being dirty fits Dojo Drama. |

**Engine:** cheats are canonical JSON (`content/cheats.json`) whose effects use the existing structured actions:
heal, damage, draw, modifyAttackPower and statuses. They are played through one generic `use-cheat` action.
There are no ID branches, and they are deterministic and testable like cards.

## The cheats (pick any)

| CL | Cheat | Effect | Notes |
|---|---|---|---|
| 2 | **Smelling Salts** | Recover 5 HP. | The healing you asked about. |
| 2 | **Energy Drink** | Draw 2 cards. | |
| 3 | **Sleeve Brass** | Your next Attack this turn gets +3 Attack Power. | |
| 3 | **Thumbtack on the Mat** | The opponent loses 3 HP. Defense does not prevent it. | Direct damage. Cannot cause a K.O. (it leaves them at 1). |
| 4 | **Smoke Bomb** | The next Attack against you before your next turn misses. | Your "smoke bomb", as an escape. |
| 4 | **Duct Tape** | Ready all your Exhausted Equipment. | |
| 5 | **Marked Deck** | Look at the top 5 cards of your deck and put them back in any order. | |
| 5 | **Rigged Market** | Refresh the Market. Your next purchase this turn costs 2 less. | |
| 6 | **Forged Signature** | Gain 4 XP. | Speeds up a belt, but you still have to pass the exam. |
| 7 | **Pocket Sand** | The opponent's next Attack must target a zone you choose. | |
| 8 | **Body Double** | Swap your fighter for another unlocked fighter. HP, Belt, deck and Equipment stay. | Your "change out their character" idea. It is the biggest build (it reuses Tag Team's swap), so it comes last. |
| 9 | **Bribe the Ref** | The opponent discards a random card, and their Tempo is spent. | |

## UI sketch

- **Setup:** a "Contraband" slot next to the fighter card. It shows the packed cheat and its charges; locked cheats appear as silhouettes with their Clearance Level, like the mystery fighters.
- **Mat:** a taped envelope by the hand ("Under the Table"). Tapping it asks for confirmation, then shows a stamp animation. The receipt and fight log say "Irregularity: Smelling Salts (+5 HP)".
- **Payroll:** "Irregularity noted −25%" as its own stub, so the cost is visible.
- **Unlock reveal:** new cheats use the same unmasking ceremony as fighters.

## Questions for the owner

1. Use the earning model above (Clearance Level unlock plus charges), or make cheats free (once per match, no charges)?
2. Keep the merit penalty, or make cheats free?
3. Which cheats go in the first batch? Suggested: Smelling Salts, Sleeve Brass, Smoke Bomb, Energy Drink, Thumbtack, Duct Tape.
4. Should Bosses cheat?
