import type { TempContractSave } from "../../../engine/ladder/temp-contract.mjs";
import { asObject, defineRecord } from "../../platform/save-record.ts";
import { saveKey } from "../../platform/save-manifest.ts";

export const TEMP_CONTRACT_KEY = saveKey("paper-fu-temp-contract-v1");

// A view for recovery: the full record (temp-contract-save.ts) writes it and declares its reader.
const header = defineRecord({ label: "Temp contract", key: TEMP_CONTRACT_KEY, version: 1, parse: asObject, empty: () => null, view: true });

// A blocked or full store keeps the draft and bout filing for the current tab's lifetime.
export let heldTempContract: TempContractSave | null = null;

export function holdTempContract(save: TempContractSave | null) {
  heldTempContract = save;
}

/** Recovery can name the saved draft without loading the rules that validate and resume it. */
export function readHiringRecovery() {
  const contract = asObject((heldTempContract ?? header.read())?.contract);
  const draft = asObject(contract?.draft);
  if (typeof contract?.id !== "string" || !contract.id || !Array.isArray(draft?.picks)) return null;
  return draft.status === "drafting" || draft.status === "fighting" ? draft.status : null;
}
