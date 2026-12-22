// Fight a Friend on an upright phone (APP-FEEL): one screen. The way tabs are its head, the slip scrolls in its body, and
// the way's one action (Start duel, Write the invite, Open, Accept and fight) is its action row, never pinned over the
// form. The pieces stay where they are written (deep in the desk and its panels) and are portalled into the screen's
// rows; anywhere else (a wider window, a phone on its side) no host is given and they render in place, as before.
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePfScreen } from "../ui/pf-screen";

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

/**
 * The page's side: whether it is a screen, the hosts to give the provider, and the refs for the screen's head and
 * action rows. The hosts exist only while it is a screen, so a wider window or a phone on its side keeps the page as it was.
 */
export function useFriendScreenSlots() {
  const screen = usePfScreen();
  const [head, setHead] = useState<HTMLDivElement | null>(null);
  const [action, setAction] = useState<HTMLDivElement | null>(null);
  const slots = useMemo(() => (screen ? { head, action } : { head: null, action: null }), [screen, head, action]);
  return { screen, slots, setHead, setAction };
}
