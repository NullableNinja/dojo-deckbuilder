// Validates the full Hiring Round save for both the Ladder links and the interviews.
// Only the interview flow needs the match engine and can launch bouts.
import { EMPTY_TEMP_SAVE, readTempSave, TEMP_CONTRACT_VERSION, type TempContractSave } from "../../../engine/ladder/temp-contract.mjs";
import { defineRecord } from "../../platform/save-record.ts";
import { heldTempContract, holdTempContract, TEMP_CONTRACT_KEY } from "./temp-contract-record.ts";

const record = defineRecord<TempContractSave>({ label: "Temp contract",
  key: TEMP_CONTRACT_KEY, version: TEMP_CONTRACT_VERSION, parse: readTempSave, empty: () => EMPTY_TEMP_SAVE,
});

export const readTempContracts = (store?: Pick<Storage, "getItem">): TempContractSave => heldTempContract ?? record.read(store);

export function writeTempContracts(save: TempContractSave, store: Pick<Storage, "setItem">): TempContractSave {
  holdTempContract(record.write(save, store) ? null : save);
  return save;
}
