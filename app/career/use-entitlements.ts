// The signed-in account's entitlements as a React hook (app/platform/account-identity.ts keeps them, framework-free).
import { useSyncExternalStore } from "react";
import { entitlements } from "../platform/account-identity";

export const useEntitlements = () => useSyncExternalStore(entitlements.subscribe, entitlements.get, entitlements.get);
