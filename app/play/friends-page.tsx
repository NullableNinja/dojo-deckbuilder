// The Friends desk (#play/friend, #play/friend/<code>; older #duel links still land here): pass-and-play on one device, postcard duels by link (create an invite,
// accept one, open a postcard), and the postcard duels in progress on this device. No server and no accounts:
// every link carries everything the engine needs. Rules are the engine's; this page only sets matches up.
import { matchEdition } from "../result/match-edition";
import { friendMemo, setFriendMemo, type HouseMemo } from "./office-memos/memo-store";
import { MemoCard } from "./office-memos/memo-card";
import { Suspense, useEffect, useMemo, useState } from "react";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import cardsJson from "../data/cards.json";
import { artistUrl, fighterIllustrationUrl } from "../cards/card-art";
import { cleanName, decodeInvite, decodePostcardOutcome, encodeInvite, inviteRetired, friendSetup, newDuelId, INVITE_PREFIX, POSTCARD_PREFIX, type FriendMeta, type Invite, type Orders } from "./friend-duel.ts";
import { duelEntries, duelHandoffs, duelLabel, fileDuel, markInviteSent, removeDuel, useDuelEntries } from "./friend-store.ts";
import { RetiredMatchNotice } from "./retired-match-notice";
import { useRetiredCodes } from "../collection/use-retired-codes.ts";
import { queueLaunch } from "./launch-queue.ts";
import { friendLaunch, hotseatRecord } from "./hotseat-save.ts";
import { newSeed, type SavedSession } from "../mat/engine-session.ts";
import { navigate, readPastedCode, serializeRoute } from "../shell/routing";
import { readUserPreferences } from "../platform/user-preferences";
import gameDefinition from "../data/game-definition.json";
import "./friends.css";
const MemoBuilder = lazyWithRetry(() => import("./office-memos/memo-builder"));
import "../ui/paste-field.css";
import { HeroIntro } from "../home/hero-intro";
import { useMediaQuery } from "../ui/use-media-query";
import { PhoneSheet } from "./play-phone";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { softFailure } from "../platform/soft-failure.ts";
import { useDrawnOnce } from "../platform/use-drawn-once.ts";

type Fighter = { catalogId: string; name: string; cardType: string; stats?: Record<string, string | number>; image?: string | null };
const FIGHTERS = (cardsJson as unknown as { cards: Fighter[] }).cards.filter((card) => card.cardType === "Character").sort((a, b) => a.name.localeCompare(b.name));
const byId = new Map(FIGHTERS.map((card) => [card.catalogId, card]));
const RULES_VERSION = gameDefinition.rulesRevision;
const art = (card: Fighter) => fighterIllustrationUrl(card) ?? artistUrl(card);
const randomFighter = (not?: string) => { const pool = FIGHTERS.filter((card) => card.catalogId !== not); return pool[Math.floor(Math.random() * pool.length)].catalogId; };

function FighterPicker({ label, value, onChange, idPrefix }: { label: string; value: string; onChange: (id: string) => void; idPrefix: string }) {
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

function OrdersChoice({ value, onChange, name }: { value: Orders; onChange: (orders: Orders) => void; name: string }) {
  return <fieldset className="friend-orders"><legend>When it is your turn to defend while you are away</legend>
    <label><input type="radio" name={name} checked={value === "auto"} onChange={() => onChange("auto")} /><span><b>Standing orders</b> The Department blocks for me with my best Defense. Fewer postcards.</span></label>
    <label><input type="radio" name={name} checked={value === "ask"} onChange={() => onChange("ask")} /><span><b>Ask me</b> Send me a postcard for every Attack. Slower, every decision mine.</span></label>
  </fieldset>;
}

/** The Escalate to HR house rule (engine/table-rules/stakes.mjs): either friend may double the stakes; the other signs or settles. */
function EscalateChoice({ checked, onChange, name }: { checked: boolean; onChange: (on: boolean) => void; name: string }) {
  return <label className="friend-house-rule-toggle">
    <input type="checkbox" name={name} checked={checked} onChange={(event) => onChange(event.target.checked)} />
    <span><b>Escalate to HR</b> · double the stakes</span>
  </label>;
}

function launchFriends(saved: SavedSession, meta: FriendMeta, viewSeat: number, hotseatExpectedId?: string | null) {
  queueLaunch(friendLaunch({ saved, meta, viewSeat }, hotseatExpectedId));
  navigate({ page: "playtest" });
}

type Handoff = { sent: boolean; message: string };

/** Copy an invite link. `sent` only when the clipboard really took it. */
async function copyLink(link: string): Promise<Handoff> {
  try { await navigator.clipboard.writeText(link); return { sent: true, message: "Link copied. Paste it to your friend in any chat." }; } catch (error) { softFailure("friend-link-copy", error); return { sent: false, message: "Copy the link below by hand." }; }
}

/** Share an invite link (the share sheet where there is one, else the clipboard). A cancelled share sends nothing. */
async function shareLink(link: string, text: string): Promise<Handoff> {
  if (typeof navigator.share !== "function") return copyLink(link);
  try { await navigator.share({ title: "Paper-Fu", text, url: link }); return { sent: true, message: "Sent." }; } catch (error) {
    return (error as Error)?.name === "AbortError" ? { sent: false, message: "" } : copyLink(link);
  }
}

const inviteText = (name: string) => `${cleanName(name, "A field agent")} challenges you to a Paper-Fu postcard duel.`;

/**
 * A draft becomes "Invite sent" only once its link really left this device (UX-18). A row's Share and Copy buttons go
 * with the draft, so `landOn` names the control that keeps the focus (the row's own button).
 */
async function handOff(id: string, attempt: Promise<Handoff>, say: (message: string) => void, landOn?: string) {
  const { sent, message } = await attempt;
  if (sent) markInviteSent(id);
  say(message);
  if (sent && landOn) window.requestAnimationFrame(() => document.getElementById(landOn)?.focus());
}

const duelRowId = (id: string) => `duel-row-${id}`;

type FriendWay = "table" | "link" | "open";
const FRIEND_WAYS: { id: FriendWay; label: string }[] = [{ id: "table", label: "Pass & play" }, { id: "link", label: "By link" }, { id: "open", label: "Open invite" }];
const wayPanel = (phone: boolean, id: FriendWay) => (phone ? { role: "tabpanel", id: `friend-way-${id}`, "aria-labelledby": `friend-way-tab-${id}` } : {});

/** Phones: the three ways to play a friend as tabs, one shown at a time (arrow keys move between them). */
function FriendWays({ value, onChange }: { value: FriendWay; onChange: (way: FriendWay) => void }) {
  const move = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const at = FRIEND_WAYS.findIndex((way) => way.id === value);
    const next = FRIEND_WAYS[(at + step + FRIEND_WAYS.length) % FRIEND_WAYS.length];
    onChange(next.id);
    (event.currentTarget.querySelector(`#friend-way-tab-${next.id}`) as HTMLButtonElement | null)?.focus();
  };
  return <div className="friend-ways" role="tablist" aria-label="Ways to play a friend" onKeyDown={move}>
    {FRIEND_WAYS.map((way) => <button type="button" role="tab" key={way.id} id={`friend-way-tab-${way.id}`} aria-selected={way.id === value} aria-controls={`friend-way-${way.id}`} tabIndex={way.id === value ? 0 : -1} onClick={() => onChange(way.id)}>{way.label}</button>)}
  </div>;
}

const linkFor = (code: string) => `${window.location.origin}${window.location.pathname}${serializeRoute({ page: "duel", code })}`;

/** This device's postcard duels; a draft invite carries its own Share and Copy actions. */
function PostcardDuels({ duels, retired }: { duels: ReturnType<typeof useDuelEntries>; retired: ReadonlySet<string> }) {
  const [rowStatus, setRowStatus] = useState("");
  if (!duels.length) return null;
  const order = { "your-move": 0, invited: 1, "their-move": 2, finished: 3 };
  const active = duels.filter((duel) => duel.status !== "finished").sort((first, next) => order[first.status] - order[next.status]);
  const history = duels.filter((duel) => duel.status === "finished");
  const row = (duel: (typeof duels)[number]) => {
      if (retired.has(duel.code)) return <li key={duel.id}><RetiredMatchNotice action={{ label: "Remove", onClick: () => removeDuel(duel.id), ariaLabel: `Remove the duel ${duel.names[0]} vs ${duel.names[1]}` }} /></li>;
      const title = `${duel.names[0]} vs ${duel.names[1]}`;
      return <li key={duel.id}><button type="button" id={duelRowId(duel.id)} onClick={() => navigate({ page: "duel", code: duel.code })}>
        <span className={`friend-duel-status is-${duel.status}${duel.draft ? " is-draft" : ""}`}>{duelLabel(duel)}</span>
        <b>{title}</b>
        <small>{duel.fighters.map((id) => byId.get(id)?.name ?? "?").join(" vs ")} · {new Date(duel.updatedAt).toLocaleDateString()}</small>
      </button>
      <details className="friend-duel-history">
        <summary>Handoff history</summary>
        <ol>{duelHandoffs(duel).map((step, index) => <li key={`${step.at}-${index}`}>
          <time dateTime={step.at}>{new Date(step.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time>
          <span>{step.status === "invited" ? step.shared ? "Invite link copied or shared" : "Invite drafted"
            : step.status === "your-move" ? "Postcard received · your move"
            : step.status === "finished" ? step.shared ? "Result link copied or shared" : "Result ready"
            : step.shared ? "Move link copied or shared" : "Move ready to send"}</span>
          {step.moves !== undefined && <small>{step.moves} decisions recorded</small>}
        </li>)}</ol>
        <p>{duel.status === "your-move" ? "Open the latest postcard to make your move."
          : duel.status === "their-move" ? duel.shared ? `Waiting for ${duel.names[1 - duel.mySeat]}’s reply.` : `Open the latest postcard and send it to ${duel.names[1 - duel.mySeat]}.`
          : duel.status === "finished" ? "The latest postcard contains the result."
          : duel.draft ? "Send the invite link to start the duel." : "Wait for your friend’s first postcard."}</p>
      </details>
      {duel.draft && <div className="friend-duel-actions">
        <button type="button" className="button primary" aria-label={`Share invite: ${title}`} onClick={() => handOff(duel.id, shareLink(linkFor(duel.code), inviteText(duel.names[duel.mySeat])), setRowStatus, duelRowId(duel.id))}>Share invite</button>
        <button type="button" className="button" aria-label={`Copy link: ${title}`} onClick={() => handOff(duel.id, copyLink(linkFor(duel.code)), setRowStatus, duelRowId(duel.id))}>Copy link</button>
      </div>}</li>;
  };
  return <section className="friend-duels" aria-labelledby="duels-title">
    <h2 id="duels-title">Your postcard duels</h2>
    {active.length > 0 && <ol>{active.map(row)}</ol>}
    {history.length > 0 && <details><summary>Finished duels ({history.length})</summary><ol>{history.map(row)}</ol></details>}
    <p className="friend-duels-status" role="status" aria-live="polite">{rowStatus}</p>
  </section>;
}

/**
 * House rules (Office Memos, app/play/office-memos): written here, where they play. The memo the next friendly plays
 * under is shown above the desk with a way back to the standard table; the builder can also send one to Quick Duel.
 */
function MemoDesk() {
  const [memo, setMemo] = useState<HouseMemo | null>(() => friendMemo());
  const [writing, setWriting] = useState(false);
  const clearMemo = () => { setFriendMemo(null); setMemo(null); };
  // Only a memo that really changed replaces this one: the desk drops a written invite when its rules change.
  const closeBuilder = () => { setWriting(false); const next = friendMemo(); if (JSON.stringify(next) !== JSON.stringify(memo)) setMemo(next); };
  return <>
    {memo ? <MemoCard memo={memo} eyebrow="House rules for your friendlies" className="friend-memo" action={<><button type="button" className="button ghost" aria-haspopup="dialog" onClick={() => setWriting(true)}>Change house rules</button><button type="button" className="button ghost" onClick={clearMemo}>Use the standard table</button></>} />
      : <button type="button" className="button ghost friend-memo-write" aria-haspopup="dialog" onClick={() => setWriting(true)}>Write house rules</button>}
    {writing && <Suspense fallback={<p role="status">Opening house rules…</p>}><MemoBuilder open={writing} onClose={closeBuilder} initial={memo ?? undefined} /></Suspense>}
    <Desk memo={memo} />
  </>;
}

/** The invite written on the desk. It carries the rules it was written under: new house rules drop it, never the old link. */
function useInviteFor(memo: HouseMemo | null) {
  const state = useState<{ id: string; code: string } | null>(null);
  const drop = state[1];
  useEffect(() => { drop(null); }, [memo, drop]);
  return state;
}

/** The desk's default fighters, drawn once it is on the page, never while it renders (app/platform/use-drawn-once.ts). */
type DeskFighters = { p1: string; p2: string; mine: string };
const drawDeskFighters = (): DeskFighters => { const p1 = randomFighter(); return { p1, p2: randomFighter(p1), mine: randomFighter() }; };

function Desk({ memo }: { memo: HouseMemo | null }) {
  const fighters = useDrawnOnce(drawDeskFighters);
  return fighters ? <DeskWithFighters memo={memo} fighters={fighters} /> : null;
}

function DeskWithFighters({ memo, fighters }: { memo: HouseMemo | null; fighters: DeskFighters }) {
  const agent = readUserPreferences().displayName;
  const [p1, setP1] = useState(fighters.p1);
  const [p2, setP2] = useState(fighters.p2);
  const [names, setNames] = useState<[string, string]>([agent, "Player 2"]);
  const [mine, setMine] = useState(fighters.mine);
  const [myName, setMyName] = useState(agent);
  const [orders, setOrders] = useState<Orders>("auto");
  const [escalateHere, setEscalateHere] = useState(false);
  const [escalateByLink, setEscalateByLink] = useState(false);
  const [invite, setInvite] = useInviteFor(memo);
  const [status, setStatus] = useState("");
  const [paste, setPaste] = useState("");
  const duels = useDuelEntries();
  const retired = useRetiredCodes(duels.map((duel) => duel.code));
  const paused = hotseatRecord.read();
  const startHotseat = () => {
    const older = hotseatRecord.read();
    if (older && !window.confirm("Start a new friendly and replace the saved Pass and Play match? Cancel to keep it.")) return;
    const id = newDuelId();
    const setup = friendSetup({ seed: newSeed(), fighters: [p1, p2], rulesVersion: RULES_VERSION, id, kind: "hotseat", edition: matchEdition("friend"), escalate: escalateHere, memo });
    launchFriends({ format: 1, setup, decisions: [] }, { kind: "hotseat", id, names: [cleanName(names[0], "Player 1"), cleanName(names[1], "Player 2")], orders: ["ask", "ask"] }, 0, older?.meta.id ?? null);
  };
  const createInvite = async () => {
    const body: Invite = { id: newDuelId(), seed: newSeed(), host: mine, hostName: cleanName(myName, "Field Agent"), hostOrders: orders, rulesVersion: RULES_VERSION, edition: matchEdition("friend"), ...(memo ? { memo } : escalateByLink ? { escalate: true as const } : {}) };
    const code = await encodeInvite(body);
    setInvite({ id: body.id, code });
    fileDuel({ id: body.id, names: [body.hostName, "?"], fighters: [mine, ""], mySeat: 0, code, status: "invited", draft: true, winner: null, updatedAt: new Date().toISOString() });
  };
  const pastedCode = readPastedCode(paste, "duel");
  const playableCode = pastedCode && (pastedCode.startsWith(`${INVITE_PREFIX}.`) || pastedCode.startsWith(`${POSTCARD_PREFIX}.`)) ? pastedCode : null;
  const pasteError = Boolean(paste.trim() && !playableCode);
  // Phones show one way to play at a time under three tabs (owner call LP-8): Pass & play, By link, Open invite (short enough to share one row at 320px).
  const phone = useMediaQuery("(max-width: 760px), (max-height: 500px) and (orientation: landscape)");
  const [way, setWay] = useState<FriendWay>("table");
  const shows = (id: FriendWay) => !phone || way === id;
  return <>
    {phone && <FriendWays value={way} onChange={setWay} />}
    <PostcardDuels duels={duels} retired={retired} />
    <div className="friend-columns">
      {shows("table") && <section className="friend-panel" aria-labelledby="hotseat-title" {...wayPanel(phone, "table")}>
        <span className="eyebrow">One device</span>
        <h2 id="hotseat-title">Pass and play</h2>
        <p>Two friends, one screen. When it is the other player's move, a cover goes over the mat until they take the device, so nobody sees the other hand.</p>
        {paused && <div className="friend-resume">
          <p><b>Saved friendly</b> · {paused.meta.names.join(" vs ")}</p>
          <button type="button" className="button primary" onClick={() => {
            const current = hotseatRecord.read();
            if (current) launchFriends(current.saved, current.meta, current.viewSeat, current.meta.id);
          }}>Resume Pass and Play</button>
        </div>}
        <div className="friend-slips">
          <div className="friend-slip"><label className="friend-name">Player 1<input value={names[0]} maxLength={24} onChange={(event) => setNames([event.target.value, names[1]])} /></label><FighterPicker label="Player 1 fights as" value={p1} onChange={setP1} idPrefix="p1" /></div>
          <div className="friend-slip"><label className="friend-name">Player 2<input value={names[1]} maxLength={24} onChange={(event) => setNames([names[0], event.target.value])} /></label><FighterPicker label="Player 2 fights as" value={p2} onChange={setP2} idPrefix="p2" /></div>
        </div>
        {p1 === p2 && <p className="friend-mirror" role="status">Mirror match · both players picked the same fighter.</p>}
        {!memo && <EscalateChoice checked={escalateHere} onChange={setEscalateHere} name="hotseat-escalate" />}
        <div className="friend-start-dock"><button type="button" className="bout-fight friend-start" onClick={startHotseat}>Start duel <span aria-hidden="true">→</span></button></div>
      </section>}

      {shows("link") && <section className="friend-panel" aria-labelledby="postcard-title" {...wayPanel(phone, "link")}>
        <span className="eyebrow">Any distance · no account</span>
        <h2 id="postcard-title">Postcard duel</h2>
        <p>Play by link, over minutes or days. Send an invite in any chat; after that, each move comes back as a postcard link that holds the whole match.</p>
        {!invite && <>
          <label className="friend-name">Your name on the postcard<input value={myName} maxLength={24} onChange={(event) => setMyName(event.target.value)} /></label>
          <FighterPicker label="You fight as" value={mine} onChange={setMine} idPrefix="me" />
          <OrdersChoice value={orders} onChange={setOrders} name="host-orders" />
          {!memo && <EscalateChoice checked={escalateByLink} onChange={setEscalateByLink} name="host-escalate" />}
        </>}
        {!invite ? <button type="button" className="bout-fight" onClick={createInvite}>Write the invite <span aria-hidden="true">→</span></button>
          : <div className="friend-invite">
            <p><b>Invite ready.</b> {cleanName(myName, "Field Agent")} fights as {byId.get(mine)?.name}. {orders === "auto" ? "Standing orders answer your defenses." : "Your friend sends back each defense decision."}</p>
            <p>When your friend accepts, their first postcard comes back to you.</p>
            <div className="friend-postcard-actions"><button type="button" className="button primary" onClick={() => handOff(invite.id, shareLink(linkFor(invite.code), inviteText(myName)), setStatus)}>Share invite</button><button type="button" className="button" onClick={() => handOff(invite.id, copyLink(linkFor(invite.code)), setStatus)}>Copy link</button><button type="button" className="button ghost" onClick={() => { setInvite(null); setStatus(""); }}>Edit and make a new link</button></div>
            <label className="friend-postcard-link"><span>Or copy the link</span><input readOnly value={linkFor(invite.code)} onFocus={(event) => event.currentTarget.select()} onCopy={() => markInviteSent(invite.id)} /></label>
            <p role="status" aria-live="polite">{status}</p>
          </div>}
      </section>}
    </div>

    {shows("open") && <form className="replay-paste" {...wayPanel(phone, "open")} onSubmit={(event) => { event.preventDefault(); if (playableCode) navigate({ page: "duel", code: playableCode }); }}>
      <label htmlFor="duel-paste">Open an invite or a postcard</label>
      <div><input id="duel-paste" value={paste} onChange={(event) => setPaste(event.target.value)} placeholder="Paste a link or a PFI1 / PFP1 code" aria-invalid={pasteError || undefined} aria-describedby={pasteError ? "duel-paste-error" : undefined} /><button type="submit" className="button primary" disabled={!playableCode}>Open</button></div>
      {pasteError && <p id="duel-paste-error" className="paste-field-error" role="status">Paste the full invite link or a code starting with PFI1 or PFP1.</p>}
    </form>}

  </>;
}

function Challenge({ invite, code }: { invite: Invite; code: string }) {
  const fighter = useDrawnOnce(() => randomFighter(invite.host));
  return fighter ? <ChallengeWithFighter invite={invite} code={code} fighter={fighter} /> : null;
}

function ChallengeWithFighter({ invite, code, fighter }: { invite: Invite; code: string; fighter: string }) {
  const [mine, setMine] = useState(fighter);
  const [myName, setMyName] = useState(readUserPreferences().displayName);
  const [orders, setOrders] = useState<Orders>("auto");
  const host = byId.get(invite.host);
  const accept = () => {
    const names: [string, string] = [invite.hostName, cleanName(myName, "Field Agent")];
    const setup = friendSetup({ seed: invite.seed, fighters: [invite.host, mine], rulesVersion: invite.rulesVersion, id: invite.id, kind: "postcard", edition: invite.edition, escalate: invite.escalate === true, memo: invite.memo });
    const meta: FriendMeta = { kind: "postcard", id: invite.id, names, orders: [invite.hostOrders, orders] };
    fileDuel({ id: invite.id, names, fighters: [invite.host, mine], mySeat: 1, code, status: "your-move", winner: null, updatedAt: new Date().toISOString() });
    launchFriends({ format: 1, setup, decisions: [] }, meta, 1);
  };
  return <section className="friend-panel friend-challenge" aria-labelledby="challenge-title">
    <span className="eyebrow">A postcard has arrived</span>
    <h2 id="challenge-title">{invite.hostName} challenges you</h2>
    {host && <figure className="friend-host"><img src={art(host)} alt="" /><figcaption>They fight as <b>{host.name}</b></figcaption></figure>}
    <p>{invite.hostName} {invite.hostOrders === "auto" ? "uses standing orders to answer defenses while away." : "asks for a postcard for each defense."}</p>
    <label className="friend-name">Your name on the postcard<input value={myName} maxLength={24} onChange={(event) => setMyName(event.target.value)} /></label>
    <FighterPicker label="You fight as" value={mine} onChange={setMine} idPrefix="guest" />
    <OrdersChoice value={orders} onChange={setOrders} name="guest-orders" />
    {invite.memo && <MemoCard memo={invite.memo} eyebrow="Their house memo" className="friend-memo" />}
    {!invite.memo && invite.escalate === true && <p className="friend-house-rule"><b>House rule: Escalate to HR.</b> Either of you may double the stakes at the start of your turn; the other signs or settles.</p>}
    <button type="button" className="bout-fight" onClick={accept}>Accept and fight <span aria-hidden="true">→</span></button>
  </section>;
}

/** A retired First Printing invite or postcard (app/play/retired-match.ts): the one message, and Remove when this device
 * lists the duel, which takes it off the list and goes back to the desk. */
function RetiredPostcard({ code }: { code: string }) {
  const listed = useDuelEntries().filter((duel) => duel.code === code);
  const remove = () => { for (const duel of listed) removeDuel(duel.id); navigate({ page: "duel" }); };
  return <RetiredMatchNotice action={listed.length ? { label: "Remove", onClick: remove, ariaLabel: "Remove this duel from this device" } : undefined} />;
}

export default function FriendsPage({ code }: { code?: string }) {
  const [state, setState] = useState<{ kind: "invite"; invite: Invite } | { kind: "older"; latest: string; moves: number | null } | { kind: "bad" } | { kind: "retired" } | { kind: "loading" } | null>(code ? { kind: "loading" } : null);
  useEffect(() => {
    if (!code) { setState(null); return; }
    let live = true;
    setState({ kind: "loading" });
    void (async () => {
      if (code.startsWith(`${INVITE_PREFIX}.`)) {
        const invite = await decodeInvite(code);
        if (!live) return;
        // Your own invite: nothing to accept, go back to the desk.
        const known = invite && duelEntries().find((duel) => duel.id === invite.id);
        if (known?.status === "invited" && known.mySeat === 0) { navigate({ page: "duel" }); return; }
        if (known?.code.startsWith(`${POSTCARD_PREFIX}.`)) {
          setState({ kind: "older", latest: known.code, moves: known.moves ?? null });
          return;
        }
        setState(!invite ? { kind: "bad" } : inviteRetired(invite) ? { kind: "retired" } : { kind: "invite", invite });
        return;
      }
      const card = await decodePostcardOutcome(code);
      if (!live) return;
      if (card === "retired") { setState({ kind: "retired" }); return; }
      if (!card) { setState({ kind: "bad" }); return; }
      // The device that sent this card keeps its own seat; anyone else takes the seat it is addressed to.
      const known = duelEntries().find((duel) => duel.id === card.meta.id);
      const moves = card.saved.decisions.length;
      if (known && known.code !== code && known.code.startsWith(`${POSTCARD_PREFIX}.`)) {
        const previous = known.moves === undefined ? await decodePostcardOutcome(known.code) : null;
        if (!live) return;
        const localMoves = known.moves ?? (previous && previous !== "retired" ? previous.saved.decisions.length : 0);
        if (localMoves > moves) { setState({ kind: "older", latest: known.code, moves: localMoves }); return; }
      }
      const seat = known && known.status !== "invited" ? known.mySeat : card.to;
      if (known?.code !== code || known.status !== "finished") fileDuel({ id: card.meta.id, names: card.meta.names, fighters: card.saved.setup.fighters as [string, string], mySeat: seat, code, status: seat === card.to ? "your-move" : "their-move", winner: null, moves, updatedAt: new Date().toISOString() });
      launchFriends(card.saved, card.meta, seat);
    })();
    return () => { live = false; };
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  const intro = useMemo(() => "Play a friend on this device, or by link from anywhere. No accounts, no server: the whole match travels in the link.", []);
  return <main className="page-shell shell friends-page" aria-labelledby="friends-title">
    <header className="page-hero"><div><span className="eyebrow">Friendly bouts · no payroll, all glory</span><h1 id="friends-title">Fight a friend</h1><HeroIntro>{intro}</HeroIntro></div>{code && <button type="button" className="button ghost" onClick={() => navigate({ page: "duel" })}>Friends desk</button>}</header>
    {state?.kind === "loading" && <p className="replay-quiet">Opening the envelope…</p>}
    {state?.kind === "bad" && <p className="replay-error" role="alert">This postcard can't be opened. The link may be cut short or changed, or come from a different version of the rules.</p>}
    {state?.kind === "older" && <section className="friend-panel" aria-labelledby="postcard-older">
      <h2 id="postcard-older">A newer postcard is on this device</h2>{state.moves !== null && <p>Your latest postcard has {state.moves} recorded decisions.</p>}
      <button type="button" className="button primary" onClick={() => navigate({ page: "duel", code: state.latest })}>Open the latest postcard</button>
    </section>}
    {state?.kind === "retired" && <RetiredPostcard code={code!} />}
    {state?.kind === "invite" && <Challenge invite={state.invite} code={code!} />}
    {!code && <MemoDesk />}
  </main>;
}
