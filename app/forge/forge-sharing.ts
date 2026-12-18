// Sharing a saved card from its screen (#forge/card/<uid>): the phone's share sheet with the postcard image and the
// link where there is one, else the postcard saved and the link copied; or just the link, or just the postcard. The
// link is the short one (app/forge/forge-code.ts) when it fits, else the full one; an uploaded picture never travels in it.
import { useEffect, useRef } from "react";
import { encodeDesign, type ForgeDesign } from "./card-forge";
import { shortCode } from "./forge-code";
import { pictureUrlOf, postcardKey, serialLabel, type BinderEntry } from "./forge-binder";
import { drawPostcard } from "./forge-postcard";
import type { ShareActions } from "./forge-card-screen";
import type { ToastInput } from "../ui/paper-toast-context";
import { softFailure } from "../platform/soft-failure.ts";

type Notice = Omit<ToastInput, "eyebrow" | "group">;
type Outlets = { toast: (input: Notice) => void; say: (message: string) => void; download: (name: string, contents: Blob) => void };
type Drawn = { key: string; file?: File | null; drawing: Promise<File | null> };

/** A card's link: the short one when it fits under 200 characters, else the full one; and what it leaves out. */
function linkFor(card: ForgeDesign) {
  const prefix = `${window.location.origin}${window.location.pathname}#forge/`;
  const short = shortCode(card, prefix);
  const notes = [card.picture ? "Your uploaded picture stays on this device; the link shows your scene instead." : "", short?.flavorDropped ? "The flavor text did not fit the short link." : ""].filter(Boolean).join(" ");
  return { url: prefix + (short?.code ?? encodeDesign(card)), notes };
}

const fileName = (name: string) => `${name.replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "forged-card"}.png`;

/** The share actions for the card on screen (null when there is none). `pictures`: stored pictures by uid. */
export function useForgeSharing(entry: BinderEntry | null, pictures: Record<string, string>, { toast, say, download }: Outlets): ShareActions | null {
  /** The postcard PNG for a saved card, or null when this browser cannot draw it. */
  const postcardFile = async (card: BinderEntry, url: string) => {
    try {
      const blob = await drawPostcard(card.design, { pictureUrl: pictureUrlOf(card.design.picture, pictures), serial: serialLabel(card.serial), link: url });
      return new File([blob], fileName(card.design.name), { type: "image/png" });
    } catch (error) { softFailure("forge: postcard", error); return null; }
  };
  // iOS Safari opens the share sheet only straight from a tap, with nothing awaited first, so the postcard is drawn
  // ahead while the card's screen is open and kept for the card it shows.
  const postcard = useRef<Drawn | null>(null);
  const postcardFor = (card: BinderEntry, url: string) => {
    const key = postcardKey(card, url, pictures);
    if (postcard.current?.key !== key) {
      const drawn: Drawn = { key, drawing: postcardFile(card, url) };
      drawn.drawing.then((file) => { drawn.file = file; });
      postcard.current = drawn;
    }
    return postcard.current;
  };
  useEffect(() => { if (entry) postcardFor(entry, linkFor(entry.design).url); }, [entry, pictures]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!entry) return null;

  const copyLink = async (url: string, notes: string) => {
    try { await navigator.clipboard.writeText(url); toast({ kind: "stamp", title: "Link copied", message: notes || "Anyone with the link sees this card and can keep it.", duration: 3200 }); }
    // The clipboard can be refused (no permission, an insecure page); the link is then offered to copy by hand.
    catch (error) { softFailure("forge: copy link", error); window.prompt("Copy this link", url); }
  };
  return {
    onCopyLink: () => { const { url, notes } = linkFor(entry.design); void copyLink(url, notes); },
    onPostcard: async () => {
      const file = await postcardFor(entry, linkFor(entry.design).url).drawing;
      if (!file) { toast({ kind: "warning", title: "No postcard", message: "This browser could not draw the card. The link still works.", duration: 3600 }); return; }
      download(file.name, file);
      toast({ kind: "stamp", title: "Postcard saved", message: `${file.name}, ready to post.`, duration: 3200 });
    },
    onShare: async () => {
      const { url, notes } = linkFor(entry.design);
      const drawn = postcardFor(entry, url);
      // A postcard already drawn is used without an await, so share() still runs straight from the tap.
      const file = drawn.file !== undefined ? drawn.file : await drawn.drawing;
      const data: ShareData = { title: entry.design.name, text: `${entry.design.name}: a card I forged in Dojo Deckbuilder.`, url, ...(file ? { files: [file] } : {}) };
      if (typeof navigator.share === "function" && (!navigator.canShare || navigator.canShare(data))) {
        try { await navigator.share(data); say(`Shared ${entry.design.name}.`); return; }
        // AbortError is the player closing the share sheet: nothing to fall back to. Other failures save and copy.
        catch (error) { if (error instanceof DOMException && error.name === "AbortError") return; }
      }
      if (file) download(file.name, file);
      await copyLink(url, [file ? "Postcard saved too." : "", notes].filter(Boolean).join(" "));
    },
  };
}
