// A piece of a page that a phone screen shows in one of its own rows (app/ui/pf-screen.tsx): rendered into `host` when
// the screen gives one, else in place. Not an overlay: the piece keeps its React tree, state and handlers either way.
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

export function HostPortal({ host, children }: { host: HTMLElement | null | undefined; children: ReactNode }) {
  return host ? createPortal(children, host) : <>{children}</>;
}
