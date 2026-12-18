// The pass-and-play handoff's hold on the shell (P2-05). Raised in the same click that decides the device changes hands,
// before React commits, so a scene change found in that commit waits (the mat's reveal waits on any overlay hold) and
// opens only after "I'm …, show my hand", for the player who now holds the device. Framework-free and idempotent.
import { holdShell } from "../shell/shell-busy.ts";

export function handoffHold() {
  let release: (() => void) | null = null;
  return {
    raise() { if (!release) release = holdShell("modal"); },
    lower() { release?.(); release = null; },
  };
}
