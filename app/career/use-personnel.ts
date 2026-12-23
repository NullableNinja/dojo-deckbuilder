// The Personnel File as React state (app/career/personnel.ts keeps the record and stays framework-free, so the
// Ladder's chain and Node tests can file to it without React).
import { useSyncExternalStore } from "react";
import { emptyPersonnel, readPersonnel, subscribePersonnel } from "./personnel.ts";

export const usePersonnel = () => useSyncExternalStore(subscribePersonnel, readPersonnel, emptyPersonnel);
