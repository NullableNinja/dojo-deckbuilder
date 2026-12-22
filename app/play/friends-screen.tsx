// Fight a Friend on an upright phone (APP-FEEL): one screen. The way tabs are its head, the slip scrolls in its body, and
// the way's one action (Start duel, Write the invite, Open, Accept and fight) is its action row, never pinned over the
// form. The pieces stay where they are written (deep in the desk and its panels) and are portalled into the screen's
// rows; anywhere else (a wider window, a phone on its side) no host is given and they render in place, as before.
import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Slots = { head: HTMLElement | null; action: HTMLElement | null };
const FriendScreenSlots = createContext<Slots>({ head: null, action: null });

export const FriendScreenProvider = FriendScreenSlots.Provider;

/** True while the desk is a phone screen: a piece then lives in the screen's head or action row. */
export const useFriendScreen = () => useContext(FriendScreenSlots).action !== null;

/** Renders `children` in the screen's head or action row when there is one, else in place. */
export function FriendSlot({ to, children }: { to: keyof Slots; children: ReactNode }) {
  const host = useContext(FriendScreenSlots)[to];
  return host ? createPortal(children, host) : <>{children}</>;
}
