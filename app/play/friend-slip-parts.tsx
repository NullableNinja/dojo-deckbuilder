// The pieces of a Fight a Friend slip, shared by the Friends desk (app/play/friends-page.tsx) and its pass-and-play
// panel (app/play/pass-and-play-panel.tsx): the fighter list and picker, the defense choices, Escalate to HR, and the
// launch of a friendly onto the mat. Presentation only; the engine and app/play/friend-duel.ts hold the rules.
import { useState } from "react";
import cardsJson from "../data/cards.json";
import gameDefinition from "../data/game-definition.json";
import { artistUrl, fighterIllustrationUrl } from "../cards/card-art";
import type { FriendMeta, Orders } from "./friend-duel.ts";
import { queueLaunch } from "./launch-queue.ts";
import { friendLaunch } from "./hotseat-save.ts";
import type { SavedSession } from "../mat/engine-session.ts";
import { navigate } from "../shell/routing";
import { useMediaQuery } from "../ui/use-media-query";
import { PhoneSheet } from "./play-phone";

export type Fighter = { catalogId: string; name: string; cardType: string; stats?: Record<string, string | number>; image?: string | null };
export const FIGHTERS = (cardsJson as unknown as { cards: Fighter[] }).cards.filter((card) => card.cardType === "Character").sort((a, b) => a.name.localeCompare(b.name));
export const byId = new Map(FIGHTERS.map((card) => [card.catalogId, card]));
export const RULES_VERSION = gameDefinition.rulesRevision;
export const art = (card: Fighter) => fighterIllustrationUrl(card) ?? artistUrl(card);
export const randomFighter = (not?: string) => { const pool = FIGHTERS.filter((card) => card.catalogId !== not); return pool[Math.floor(Math.random() * pool.length)].catalogId; };

export function FighterPicker({ label, value, onChange, idPrefix }: { label: string; value: string; onChange: (id: string) => void; idPrefix: string }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const compact = useMediaQuery("(max-width: 760px), (max-height: 500px) and (orientation: landscape)");
  const shown = FIGHTERS.filter((card) => card.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const chosen = byId.get(value);
  const pick = (id: string) => { onChange(id); setOpen(false); };
  const choices = <>
    <div className="friend-picker-tools"><input type="search" aria-label={`Find a fighter for ${label}`} placeholder="Find a fighter" value={query} onChange={(event) => setQuery(event.target.value)} /><button type="button" className="button ghost" onClick={() => pick(randomFighter(value))}>Random</button></div>
    {!shown.length && <p role="status">No fighters match your search.</p>}
    <div className="friend-picker-grid" role="radiogroup" aria-label={label}>
      {shown.map((card) => <button key={card.catalogId} id={`${idPrefix}-${card.catalogId}`} type="button" role="radio" aria-checked={card.catalogId === value} className={card.catalogId === value ? "is-chosen" : ""} onClick={() => pick(card.catalogId)}>
        <img src={art(card)} alt="" loading="lazy" decoding="async" /><span>{card.name}</span>
      </button>)}
    </div>
  </>;
  return <fieldset className="friend-picker">
    <legend>{label}</legend>
    {compact ? <>
      <button type="button" className="friend-picker-current" aria-haspopup="dialog" onClick={() => { setQuery(""); setOpen(true); }}>
        {chosen && <img src={art(chosen)} alt="" />}<b>{chosen?.name ?? "Choose a fighter"}</b><span>Change</span>
      </button>
      <PhoneSheet title={label} open={open} onClose={() => setOpen(false)}>{choices}</PhoneSheet>
    </> : choices}
  </fieldset>;
}

export function OrdersChoice({ value, onChange, name }: { value: Orders; onChange: (orders: Orders) => void; name: string }) {
  return <fieldset className="friend-orders"><legend>When it is your turn to defend while you are away</legend>
    <label><input type="radio" name={name} checked={value === "auto"} onChange={() => onChange("auto")} /><span><b>Standing orders</b> The Department blocks for me with my best Defense. Fewer postcards.</span></label>
    <label><input type="radio" name={name} checked={value === "ask"} onChange={() => onChange("ask")} /><span><b>Ask me</b> Send me a postcard for every Attack. Slower, every decision mine.</span></label>
  </fieldset>;
}

/** The Escalate to HR house rule (engine/table-rules/stakes.mjs): either friend may double the stakes; the other signs or settles. */
export function EscalateChoice({ checked, onChange, name }: { checked: boolean; onChange: (on: boolean) => void; name: string }) {
  return <label className="friend-house-rule-toggle">
    <input type="checkbox" name={name} checked={checked} onChange={(event) => onChange(event.target.checked)} />
    <span><b>Escalate to HR</b> · double the stakes</span>
  </label>;
}

export function launchFriends(saved: SavedSession, meta: FriendMeta, viewSeat: number, hotseatExpectedId?: string | null) {
  queueLaunch(friendLaunch({ saved, meta, viewSeat }, hotseatExpectedId));
  navigate({ page: "playtest" });
}

/** Pass and play: how defenses are answered while the attacker holds the device. Both players share the choice. */
export function DefendingChoice({ value, onChange }: { value: Orders; onChange: (orders: Orders) => void }) {
  return <fieldset className="friend-orders"><legend>Defending</legend>
    <label><input type="radio" name="hotseat-defending" checked={value === "auto"} onChange={() => onChange("auto")} /><span><b>Quick defense</b> Each fighter blocks with their best Defense by standing orders, so the phone stays with the attacker.</span></label>
    <label><input type="radio" name="hotseat-defending" checked={value === "ask"} onChange={() => onChange("ask")} /><span><b>Hand it over</b> The defender takes the phone to choose every block. Slower, every decision yours.</span></label>
  </fieldset>;
}
