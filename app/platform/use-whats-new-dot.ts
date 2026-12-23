// The What's new dot for the shell: the newest entry's key comes from the build (virtual:whats-new-newest, vite.config.ts),
// so the badge knows whether there is news without downloading the entries. The badge and the card's row share it.
import { useSyncExternalStore } from "react";
import newest from "virtual:whats-new-newest";
import { markSeenThrough, subscribeWhatsNewSeen, unseenSince } from "./whats-new-seen.ts";

export const useWhatsNewUnseen = () => useSyncExternalStore(subscribeWhatsNewSeen, () => unseenSince(newest), () => false);
export const markWhatsNewRead = () => markSeenThrough(newest);
