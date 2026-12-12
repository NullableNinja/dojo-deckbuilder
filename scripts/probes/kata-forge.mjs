// Kata Forge: searches for new Kata Problems on the real engine. It deals random positions from a curated pool
// of order-sensitive cards, lets the solver (app/learn/kata-problems.ts) measure the most damage each can deal, sets the
// defender's HP to exactly that, and keeps the positions where only a few lines of play win. Text (title, brief,
// hint, lesson) is written by a person afterwards: the forge only proves that a puzzle exists.
//   node --experimental-strip-types scripts/probes/kata-forge.mjs [tries=200] [seed=1]
import { solveProblem } from "../../app/learn/kata-problems.ts";

const ATTACKS = ["DDB-ATK-CORE-005", "DDB-ATK-CORE-029", "DDB-ATK-CORE-022", "DDB-ATK-CORE-018", "DDB-ATK-CORE-045", "DDB-ATK-CORE-030", "DDB-ATK-CORE-050", "DDB-ATK-CORE-056", "DDB-ATK-CORE-061", "DDB-ATK-CORE-053", "DDB-ATK-CORE-025", "DDB-ATK-CORE-027", "DDB-ATK-CORE-009", "DDB-ATK-CORE-028", "DDB-ATK-CORE-035", "DDB-ATK-CORE-054", "DDB-ATK-CORE-023", "DDB-STA-CORE-002", "DDB-STA-CORE-003", "DDB-STA-CORE-004"];
const SETUPS = ["DDB-KAT-CORE-007", "DDB-KAT-CORE-008", "DDB-KAT-CORE-003", "DDB-KAT-CORE-015", "DDB-KAT-CORE-016", "DDB-KAT-CORE-026", "DDB-KAT-CORE-032", "DDB-KAT-CORE-040", "DDB-KAT-CORE-044", "DDB-KAT-CORE-049", "DDB-KAT-CORE-057", "DDB-KAT-CORE-062", "DDB-CON-CORE-052", "DDB-CON-CORE-037", "DDB-CON-CORE-007", "DDB-CON-CORE-004", "DDB-CON-CORE-062", "DDB-CON-CORE-013", "DDB-STA-CORE-005"];
const WEAPONS = ["DDB-WPN-CORE-001", "DDB-WPN-CORE-012", "DDB-WPN-CORE-015", "DDB-WPN-CORE-005", "DDB-WPN-CORE-009", "DDB-WPN-CORE-002"];
const GUARDS = ["DDB-STA-CORE-006", "DDB-STA-CORE-007", "DDB-STA-CORE-009", "DDB-STA-CORE-010"];
const ARMOR = ["DDB-DEQ-CORE-008", "DDB-DEQ-CORE-009", "DDB-DEQ-CORE-005"];
const DRAWS = ["DDB-STA-CORE-001", "DDB-ATK-CORE-023", "DDB-ATK-CORE-045", "DDB-STA-CORE-003"];

const tries = Number(process.argv[2] ?? 200);
let state = Number(process.argv[3] ?? 1) >>> 0;
const rand = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 2 ** 32; };
const pick = (list) => list[Math.floor(rand() * list.length)];
const some = (list, count) => Array.from({ length: count }, () => pick(list));

const found = [];
for (let index = 0; index < tries; index += 1) {
  const attacks = 2 + Math.floor(rand() * 2);
  const setups = 1 + Math.floor(rand() * 2);
  const hand = [...some(ATTACKS, attacks), ...some(SETUPS, setups)];
  const attacker = { hand, deckTop: [pick(DRAWS), "DDB-STA-CORE-001"] };
  if (rand() < 0.3) attacker.equipment = [pick(WEAPONS)];
  const defender = { hp: 999, hand: rand() < 0.4 ? some(GUARDS, 2) : ["DDB-STA-CORE-001", "DDB-STA-CORE-001"] };
  if (rand() < 0.3) defender.equipment = [pick(ARMOR)];
  const problem = { id: `forge-${index}`, number: 0, title: "", difficulty: 1, brief: "", hint: "", lesson: "", fighters: ["DDB-CHR-CORE-030", "DDB-CHR-CORE-033"], seed: 100 + index, edition: "first-printing", position: { seats: [attacker, defender] } };
  try {
    const best = solveProblem(problem, { measure: true, limit: 6000 }).best;
    if (best < 8) continue;
    defender.hp = best;
    const solution = solveProblem(problem, { limit: 6000 });
    const ratio = solution.wins / solution.lines;
    if (solution.lines < 8 || solution.lines >= 6000 || ratio > 0.2 || solution.wins === 0) continue;
    found.push({ ratio: Number(ratio.toFixed(3)), wins: solution.wins, lines: solution.lines, problem, winning: solution.winning.slice(0, 2) });
    console.error(`#${index} best ${best} wins ${solution.wins}/${solution.lines}`);
  } catch (error) { console.error(`#${index} ${error.message}`); }
}
found.sort((a, b) => a.ratio - b.ratio);
console.log(JSON.stringify(found, null, 1));
