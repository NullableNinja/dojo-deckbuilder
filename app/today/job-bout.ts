// The contract bout's data stays with the Job Board and match routes. Home only needs the postings.
import scoring from "../../content/scoring.json" with { type: "json" };
import { hashText } from "../../engine/run/seeds.mjs";
import { contractById, RETRY_FOCUS, tierOf, type Contract } from "./job-board.ts";
import { contractHouseRules } from "./quota-contract.ts";

/** A bonus clause is an objective engine/scoring.mjs judgeClause tests over a finished bout. */
type BonusClause = { id: string; label: string } & Record<string, unknown>;
const CLAUSES = new Map((scoring.clauses as BonusClause[]).map((clause) => [clause.id, clause]));

/** The contract's own bonus clause or its tier's default. Null when it has none. */
export function bonusClauseOf(contract: Contract): BonusClause | null {
  const id = contract.bonus === undefined ? (tierOf(contract) as { bonus?: string }).bonus : contract.bonus;
  return (id && CLAUSES.get(id)) || null;
}

/** The Quick Duel for a contract, including its starting position and retry support. */
export function contractSetup(day: string, contract: Contract, fighterId: string, losses = 0) {
  const twist = contract.twist ?? {};
  const focus = (twist.yourFocus ?? 0) + (losses > 0 ? RETRY_FOCUS : 0);
  const you = { ...(twist.yourHp ? { hp: twist.yourHp } : {}), ...(focus ? { focus } : {}), ...(twist.yourEquipment ? { equipment: twist.yourEquipment } : {}) };
  const them = { ...(twist.opponentHp ? { maxHp: twist.opponentHp, hp: twist.opponentHp } : {}), ...(twist.opponentEquipment ? { equipment: twist.opponentEquipment } : {}) };
  return {
    fighterId, opponentId: contract.opponent, seed: hashText(`job-board:${day}:${contract.id}:attempt:${losses}`), difficulty: tierOf(contract).difficulty,
    position: { seats: [you, them] }, houseRules: contractHouseRules(contract),
    event: { kind: "contract", id: `${day}/${contract.id}/bout` },
  };
}

/** The day and contract from a contract bout's event ID, including IDs from before retry support. */
export function parseContractEvent(id: string) {
  const [day, contractId] = id.split("/");
  const contract = contractById(contractId ?? "");
  return day && contract ? { day, contract } : null;
}

/** A twist in words, for the contract card. */
export function twistLines(contract: Contract, nameOf: (id: string) => string) {
  const twist = contract.twist ?? {};
  return [
    twist.opponentHp && `Opponent has ${twist.opponentHp} HP`,
    twist.opponentEquipment?.length && `Opponent carries ${twist.opponentEquipment.map(nameOf).join(", ")}`,
    twist.yourHp && `You start at ${twist.yourHp} HP`,
    twist.yourFocus && `You start with ${twist.yourFocus} Focus`,
    twist.yourEquipment?.length && `You carry ${twist.yourEquipment.map(nameOf).join(", ")}`,
  ].filter(Boolean) as string[];
}
