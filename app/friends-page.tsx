// The Friends desk (#duel, #duel/<code>): pass-and-play on one device, postcard duels by link (create an invite,
// accept one, open a postcard), and the postcard duels in progress on this device. No server and no accounts:
// every link carries everything the engine needs. Rules are the engine's; this page only sets matches up.
import { useEffect, useMemo, useState } from "react";
import cardsJson from "./data/cards.json";
import { artistUrl, fighterIllustrationUrl } from "./card-art";
import { cleanName, decodeInvite, decodePostcard, encodeInvite, friendSetup, newDuelId, INVITE_PREFIX, POSTCARD_PREFIX, type FriendMeta, type Invite, type Orders } from "./friend-duel.ts";
import { fileDuel, useDuelEntries } from "./friend-store.ts";
import { queueLaunch } from "./launch-queue.ts";
import { newSeed, type SavedSession } from "./engine-session.ts";
import { navigate, serializeRoute } from "./routing";
import { readUserPreferences } from "./user-preferences";
import rulesData from "./data/rules.json";
import "./friends.css";

type Fighter = { catalogId: string; name: string; cardType: string; stats?: Record<string, string | number>; image?: string | null };
const FIGHTERS = (cardsJson as unknown as { cards: Fighter[] }).cards.filter((card) => card.cardType === "Character").sort((a, b) => a.name.localeCompare(b.name));
const byId = new Map(FIGHTERS.map((card) => [card.catalogId, card]));
const RULES_VERSION = (rulesData as { version?: string }).version ?? "rules";
const art = (card: Fighter) => fighterIllustrationUrl(card) ?? artistUrl(card);
const randomFighter = (not?: string) => { const pool = FIGHTERS.filter((card) => card.catalogId !== not); return pool[Math.floor(Math.random() * pool.length)].catalogId; };

function FighterPicker({ label, value, onChange, idPrefix }: { label: string; value: string; onChange: (id: string) => void; idPrefix: string }) {
  const [query, setQuery] = useState("");
  const shown = FIGHTERS.filter((card) => card.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  const chosen = byId.get(value);
  return <fieldset className="friend-picker">
    <legend>{label}: <b>{chosen?.name ?? "choose"}</b></legend>
    <div className="friend-picker-tools"><input type="search" aria-label={`Find a fighter for ${label}`} placeholder="Find a fighter" value={query} onChange={(event) => setQuery(event.target.value)} /><button type="button" className="button ghost" onClick={() => onChange(randomFighter(value))}>Random</button></div>
    <div className="friend-picker-grid" role="radiogroup" aria-label={label}>
      {shown.map((card) => <button key={card.catalogId} id={`${idPrefix}-${card.catalogId}`} type="button" role="radio" aria-checked={card.catalogId === value} className={card.catalogId === value ? "is-chosen" : ""} onClick={() => onChange(card.catalogId)}>
        <img src={art(card)} alt="" loading="lazy" decoding="async" /><span>{card.name}</span>
      </button>)}
    </div>
  </fieldset>;
}

function OrdersChoice({ value, onChange, name }: { value: Orders; onChange: (orders: Orders) => void; name: string }) {
  return <fieldset className="friend-orders"><legend>When it is your turn to defend while you are away</legend>
    <label><input type="radio" name={name} checked={value === "auto"} onChange={() => onChange("auto")} /><span><b>Standing orders</b> The Department blocks for me with my best Defense. Fewer postcards.</span></label>
    <label><input type="radio" name={name} checked={value === "ask"} onChange={() => onChange("ask")} /><span><b>Ask me</b> Send me a postcard for every Attack. Slower, every decision mine.</span></label>
  </fieldset>;
}

function launchFriends(saved: SavedSession, meta: FriendMeta, viewSeat: number) {
  const [fighterId, opponentId] = saved.setup.fighters;
  queueLaunch({ mode: "quick-duel", fighterId, opponentId, seed: saved.setup.seed, table: saved.setup.table ?? {}, difficulty: "certified", event: saved.setup.event ?? { kind: meta.kind }, restore: saved, viewSeat, friends: meta });
  navigate({ page: "playtest" });
}

async function shareLink(link: string, text: string) {
  try {
    if (typeof navigator.share === "function") { await navigator.share({ title: "Paper-Fu", text, url: link }); return "Sent."; }
    await navigator.clipboard.writeText(link); return "Link copied. Paste it to your friend in any chat.";
  } catch (error) {
    if ((error as Error)?.name === "AbortError") return "";
    try { await navigator.clipboard.writeText(link); return "Link copied."; } catch { return "Copy the link below by hand."; }
  }
}

const linkFor = (code: string) => `${window.location.origin}${window.location.pathname}${serializeRoute({ page: "duel", code })}`;

function Desk() {
  const agent = readUserPreferences().displayName;
  const [p1, setP1] = useState(() => randomFighter());
  const [p2, setP2] = useState(() => randomFighter(p1));
  const [names, setNames] = useState<[string, string]>(["Player 1", "Player 2"]);
  const [mine, setMine] = useState(() => randomFighter());
  const [myName, setMyName] = useState(agent);
  const [orders, setOrders] = useState<Orders>("auto");
  const [invite, setInvite] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [paste, setPaste] = useState("");
  const duels = useDuelEntries();
  const startHotseat = () => {
    const id = newDuelId();
    const setup = friendSetup({ seed: newSeed(), fighters: [p1, p2], rulesVersion: RULES_VERSION, id, kind: "hotseat" });
    launchFriends({ format: 1, setup, decisions: [] }, { kind: "hotseat", id, names: [cleanName(names[0], "Player 1"), cleanName(names[1], "Player 2")], orders: ["ask", "ask"] }, 0);
  };
  const createInvite = async () => {
    const body: Invite = { id: newDuelId(), seed: newSeed(), host: mine, hostName: cleanName(myName, "Field Agent"), hostOrders: orders, rulesVersion: RULES_VERSION };
    const code = await encodeInvite(body);
    setInvite(code);
    fileDuel({ id: body.id, names: [body.hostName, "?"], fighters: [mine, ""], mySeat: 0, code, status: "invited", winner: null, updatedAt: new Date().toISOString() });
  };
  const pasted = paste.trim();
  const pastedCode = pasted.includes("#duel/") ? decodeURIComponent(pasted.split("#duel/")[1] ?? "") : pasted;
  const pasteOk = pastedCode.startsWith(`${INVITE_PREFIX}.`) || pastedCode.startsWith(`${POSTCARD_PREFIX}.`);
  return <>
    <div className="friend-columns">
      <section className="friend-panel" aria-labelledby="hotseat-title">
        <span className="eyebrow">One device</span>
        <h2 id="hotseat-title">Pass and play</h2>
        <p>Two friends, one screen. When it is the other player's move, a cover goes over the mat until they take the device, so nobody sees the other hand.</p>
        <div className="friend-names"><label>Player 1<input value={names[0]} maxLength={24} onChange={(event) => setNames([event.target.value, names[1]])} /></label><label>Player 2<input value={names[1]} maxLength={24} onChange={(event) => setNames([names[0], event.target.value])} /></label></div>
        <FighterPicker label="Player 1 fights as" value={p1} onChange={setP1} idPrefix="p1" />
        <FighterPicker label="Player 2 fights as" value={p2} onChange={setP2} idPrefix="p2" />
        <button type="button" className="bout-fight" onClick={startHotseat}>Start the friendly <span aria-hidden="true">→</span></button>
      </section>

      <section className="friend-panel" aria-labelledby="postcard-title">
        <span className="eyebrow">Any distance · no account</span>
        <h2 id="postcard-title">Postcard duel</h2>
        <p>Play by link, over minutes or days. Send an invite in any chat; after that, each move comes back as a postcard link that holds the whole match.</p>
        <label className="friend-name">Your name on the postcard<input value={myName} maxLength={24} onChange={(event) => setMyName(event.target.value)} /></label>
        <FighterPicker label="You fight as" value={mine} onChange={setMine} idPrefix="me" />
        <OrdersChoice value={orders} onChange={setOrders} name="host-orders" />
        {!invite ? <button type="button" className="bout-fight" onClick={createInvite}>Write the invite <span aria-hidden="true">→</span></button>
          : <div className="friend-invite">
            <p><b>Invite ready.</b> Send it to your friend. When they accept, their first postcard comes back to you.</p>
            <div className="friend-postcard-actions"><button type="button" className="button primary" onClick={async () => setStatus(await shareLink(linkFor(invite), `${cleanName(myName, "A field agent")} challenges you to a Paper-Fu postcard duel.`))}>Send the invite</button><button type="button" className="button ghost" onClick={() => { setInvite(null); setStatus(""); }}>Write another</button></div>
            <label className="friend-postcard-link"><span>Or copy the link</span><input readOnly value={linkFor(invite)} onFocus={(event) => event.currentTarget.select()} /></label>
            <p role="status" aria-live="polite">{status}</p>
          </div>}
      </section>
    </div>

    <form className="replay-paste" onSubmit={(event) => { event.preventDefault(); if (pasteOk) navigate({ page: "duel", code: pastedCode }); }}>
      <label htmlFor="duel-paste">Open an invite or a postcard</label>
      <div><input id="duel-paste" value={paste} onChange={(event) => setPaste(event.target.value)} placeholder="Paste a link or a PFI1 / PFP1 code" /><button type="submit" className="button primary" disabled={!pasteOk}>Open</button></div>
    </form>

    {duels.length > 0 && <section className="friend-duels" aria-labelledby="duels-title">
      <h2 id="duels-title">Your postcard duels</h2>
      <ol>{duels.map((duel) => {
        const label = duel.status === "your-move" ? "Your move" : duel.status === "their-move" ? `Waiting on ${duel.names[1 - duel.mySeat]}` : duel.status === "invited" ? "Invite sent" : duel.winner === duel.mySeat ? "You won" : "Finished";
        return <li key={duel.id}><button type="button" onClick={() => navigate({ page: "duel", code: duel.code })}>
          <span className={`friend-duel-status is-${duel.status}`}>{label}</span>
          <b>{duel.names[0]} vs {duel.names[1]}</b>
          <small>{duel.fighters.map((id) => byId.get(id)?.name ?? "?").join(" vs ")} · {new Date(duel.updatedAt).toLocaleDateString()}</small>
        </button></li>;
      })}</ol>
    </section>}
  </>;
}

function Challenge({ invite, code }: { invite: Invite; code: string }) {
  const [mine, setMine] = useState(() => randomFighter(invite.host));
  const [myName, setMyName] = useState(readUserPreferences().displayName);
  const [orders, setOrders] = useState<Orders>("auto");
  const host = byId.get(invite.host);
  const accept = () => {
    const names: [string, string] = [invite.hostName, cleanName(myName, "Field Agent")];
    const setup = friendSetup({ seed: invite.seed, fighters: [invite.host, mine], rulesVersion: invite.rulesVersion, id: invite.id, kind: "postcard" });
    const meta: FriendMeta = { kind: "postcard", id: invite.id, names, orders: [invite.hostOrders, orders] };
    fileDuel({ id: invite.id, names, fighters: [invite.host, mine], mySeat: 1, code, status: "your-move", winner: null, updatedAt: new Date().toISOString() });
    launchFriends({ format: 1, setup, decisions: [] }, meta, 1);
  };
  return <section className="friend-panel friend-challenge" aria-labelledby="challenge-title">
    <span className="eyebrow">A postcard has arrived</span>
    <h2 id="challenge-title">{invite.hostName} challenges you</h2>
    {host && <figure className="friend-host"><img src={art(host)} alt="" /><figcaption>They fight as <b>{host.name}</b></figcaption></figure>}
    <label className="friend-name">Your name on the postcard<input value={myName} maxLength={24} onChange={(event) => setMyName(event.target.value)} /></label>
    <FighterPicker label="You fight as" value={mine} onChange={setMine} idPrefix="guest" />
    <OrdersChoice value={orders} onChange={setOrders} name="guest-orders" />
    <button type="button" className="bout-fight" onClick={accept}>Accept and fight <span aria-hidden="true">→</span></button>
  </section>;
}

export default function FriendsPage({ code }: { code?: string }) {
  const [state, setState] = useState<{ kind: "invite"; invite: Invite } | { kind: "bad" } | { kind: "loading" } | null>(code ? { kind: "loading" } : null);
  const duels = useDuelEntries();
  useEffect(() => {
    if (!code) { setState(null); return; }
    let live = true;
    setState({ kind: "loading" });
    void (async () => {
      if (code.startsWith(`${INVITE_PREFIX}.`)) {
        const invite = await decodeInvite(code);
        if (!live) return;
        // Your own invite: nothing to accept, go back to the desk.
        if (invite && duels.some((duel) => duel.id === invite.id && duel.status === "invited" && duel.mySeat === 0)) { navigate({ page: "duel" }); return; }
        setState(invite ? { kind: "invite", invite } : { kind: "bad" });
        return;
      }
      const card = await decodePostcard(code);
      if (!live) return;
      if (!card) { setState({ kind: "bad" }); return; }
      // The device that sent this card keeps its own seat; anyone else takes the seat it is addressed to.
      const known = duels.find((duel) => duel.id === card.meta.id);
      const seat = known && known.status !== "invited" ? known.mySeat : card.to;
      fileDuel({ id: card.meta.id, names: card.meta.names, fighters: card.saved.setup.fighters as [string, string], mySeat: seat, code, status: seat === card.to ? "your-move" : "their-move", winner: null, updatedAt: new Date().toISOString() });
      launchFriends(card.saved, card.meta, seat);
    })();
    return () => { live = false; };
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  const intro = useMemo(() => "Play a friend on this device, or by link from anywhere. No accounts, no server: the whole match travels in the link.", []);
  return <main className="page-shell shell friends-page" aria-labelledby="friends-title">
    <header className="replay-hero"><div><span className="eyebrow">Friendly bouts · no payroll, all glory</span><h1 id="friends-title">Fight a friend</h1><p>{intro}</p></div>{code && <button type="button" className="button ghost" onClick={() => navigate({ page: "duel" })}>Friends desk</button>}</header>
    {state?.kind === "loading" && <p className="replay-quiet">Opening the envelope…</p>}
    {state?.kind === "bad" && <p className="replay-error">That link could not be opened. It may be cut short, or from a different version of the rules.</p>}
    {state?.kind === "invite" && <Challenge invite={state.invite} code={code!} />}
    {!code && <Desk />}
  </main>;
}
