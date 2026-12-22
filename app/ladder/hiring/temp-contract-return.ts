// The Temp contract's save as the panel shows it. The mat files nothing for a Temp contract: a finished bout is filed
// here, when the panel mounts and, with the panel already on screen, as soon as the mat says a bout finished. That second
// case is a bout handed to Auto ("Hand it to Auto and go") and played out in the live bout pop-up over #ladder/hiring;
// without it the panel kept offering the finished bout until a reload. fileFinishedBout files each bout of a contract once.
import { useEffect, useState } from "react";
import { AUTO_FINISHED_EVENT } from "../../mat/auto-finished.ts";
import { watchRecord } from "../../result/watched-record";
import { fileFinishedBout, readTempContracts, TEMP_CONTRACT_KEY, type TempContractSave } from "./temp-contract-store";

/** The contract save, kept current: filed on mount and on each finished bout, re-read whenever its record changes. */
export function useTempContractSave() {
  const state = useState<TempContractSave>(() => fileFinishedBout());
  const setSaved = state[1];
  useEffect(() => watchRecord(TEMP_CONTRACT_KEY, () => setSaved(readTempContracts())), [setSaved]);
  useEffect(() => {
    const file = () => setSaved(fileFinishedBout());
    window.addEventListener(AUTO_FINISHED_EVENT, file);
    return () => window.removeEventListener(AUTO_FINISHED_EVENT, file);
  }, [setSaved]);
  return state;
}
