// The Friends desk (#play/friend, #play/friend/<code>; older #duel links still land here): pass-and-play on one device, postcard duels by link (create an invite,
// accept one, open a postcard), and the postcard duels in progress on this device. No server and no accounts:
// every link carries everything the engine needs. Rules are the engine's; this page only sets matches up.
import { matchEdition } from "../result/match-edition";
import { friendMemo, setFriendMemo, type HouseMemo } from "./office-memos/memo-store";
import { MemoCard } from "./office-memos/memo-card";
import { Suspense, useEffect, useMemo, useState } from "react";
import { lazyWithRetry } from "../shell/lazy-with-retry";
import { cleanName, decodeInvite, decodePostcardOutcome, encodeInvite, inviteRetired, friendSetup, newDuelId, INVITE_PREFIX, POSTCARD_PREFIX, type FriendMeta, type Invite, type Orders } from "./friend-duel.ts";
import { duelEntries, duelHandoffs, duelLabel, fileDuel, markInviteSent, removeDuel, useDuelEntries } from "./friend-store.ts";
import { RetiredMatchNotice } from "./retired-match-notice";
import { useRetiredCodes } from "../collection/use-retired-codes.ts";
import { newSeed } from "../mat/engine-session.ts";
import { navigate, readPastedCode, serializeRoute } from "../shell/routing";
import { readUserPreferences } from "../platform/user-preferences";
import "./friends.css";
import "./friends-phone.css";
const MemoBuilder = lazyWithRetry(() => import("./office-memos/memo-builder"));
import "../ui/paste-field.css";
import { HeroIntro } from "../home/hero-intro";
import { useMediaQuery } from "../ui/use-media-query";
import { art, byId, EscalateChoice, FighterPicker, launchFriends, OrdersChoice, randomFighter, RULES_VERSION } from "./friend-slip-parts";
import { PassAndPlayPanel } from "./pass-and-play-panel";
import { FriendScreenProvider, FriendSlot, useFriendScreen, useFriendScreenSlots } from "./friends-screen";
import { PfScreen } from "../ui/pf-screen";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { softFailure } from "../platform/soft-failure.ts";
import { useDrawnOnce } from "../platform/use-drawn-once.ts";

type Handoff = { sent: boolean; message: string };

/** Copy an invite link. `sent` only when the clipboard really took it. */
async function copyLink(link: string): Promise<Handoff> {
  try { await navigator.clipboard.writeText(link); return { sent: true, message: "Link copied. Paste it to your friend in any chat." }; } catch (error) { softFailure("friend-link-copy", error); return { sent: false, message: "Copy the link below by hand." }; }
}

/** Share an invite link (the share sheet where there is one, else the clipboard). A cancelled share sends nothing. */
async function shareLink(link: string, text: string): Promise<Handoff> {
  if (typeof navigator.share !== "function") return copyLink(link);
  try { await navigator.share({ title: "Dojo Deckbuilder", text, url: link }); return { sent: true, message: "Sent." }; } catch (error) {
    return (error as Error)?.name === "AbortError" ? { sent: false, message: "" } : copyLink(link);
  }
}

const inviteText = (name: string) => `${cleanName(name, "A field agent")} challenges you to a Dojo Deckbuilder postcard duel.`;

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
/** The way tab belongs to its history entry (the "entry:" prefix, app/shell/routing.ts): Back finds the tab you left. */
const WAY_STATE = "entry:friendWay";
const readWay = (): FriendWay => { const saved = window.history.state?.[WAY_STATE]; return FRIEND_WAYS.some((way) => way.id === saved) ? saved : "table"; };
const keepWay = (way: FriendWay) => window.history.replaceState({ ...(window.history.state ?? {}), [WAY_STATE]: way }, "", window.location.href);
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

/** Open an invite or a postcard by its link or code. On a phone screen Open is the screen's action: it names its form
 * (the tab panel's id, friend-way-open), so it still submits it from the action row. */
function OpenInvite({ phone, paste, setPaste }: { phone: boolean; paste: string; setPaste: (paste: string) => void }) {
  const pastedCode = readPastedCode(paste, "duel");
  const playableCode = pastedCode && (pastedCode.startsWith(`${INVITE_PREFIX}.`) || pastedCode.startsWith(`${POSTCARD_PREFIX}.`)) ? pastedCode : null;
  const pasteError = Boolean(paste.trim() && !playableCode);
  const inScreen = useFriendScreen();
  const openButton = <button type="submit" form={inScreen ? wayPanel(true, "open").id : undefined} className={inScreen ? "bout-fight" : "button primary"} disabled={!playableCode}>Open</button>;
  return <>
    <form className="replay-paste" {...wayPanel(phone, "open")} onSubmit={(event) => { event.preventDefault(); if (playableCode) navigate({ page: "duel", code: playableCode }); }}>
      <label htmlFor="duel-paste">Open an invite or a postcard</label>
      <div><input id="duel-paste" value={paste} onChange={(event) => setPaste(event.target.value)} placeholder="Paste a link or a PFI1 / PFP1 code" aria-invalid={pasteError || undefined} aria-describedby={pasteError ? "duel-paste-error" : undefined} />{!inScreen && openButton}</div>
      {pasteError && <p id="duel-paste-error" className="paste-field-error" role="status">Paste the full invite link or a code starting with PFI1 or PFP1.</p>}
    </form>
    {inScreen && <FriendSlot to="action">{openButton}</FriendSlot>}
  </>;
}

/** The invite written on the desk. It carries the rules it was written under: new house rules drop it, never the old link. */
function useInviteFor(memo: HouseMemo | null) {
  const state = useState<{ id: string; code: string } | null>(null);
  const drop = state[1];
  useEffect(() => { drop(null); }, [memo, drop]);
  return state;
}

/**
 * The desk's default postcard fighter, drawn once it is on the page, never while it renders (app/platform/use-drawn-once.ts).
 * The pass-and-play slip draws its own two (app/play/pass-and-play-panel.tsx).
 */
const drawDeskFighter = () => randomFighter();

function Desk({ memo }: { memo: HouseMemo | null }) {
  const fighter = useDrawnOnce(drawDeskFighter);
  return fighter ? <DeskWithFighter memo={memo} fighter={fighter} /> : null;
}

function DeskWithFighter({ memo, fighter }: { memo: HouseMemo | null; fighter: string }) {
  const agent = readUserPreferences().displayName;
  const [mine, setMine] = useState(fighter);
  const [myName, setMyName] = useState(agent);
  const [orders, setOrders] = useState<Orders>("auto");
  const [escalateByLink, setEscalateByLink] = useState(false);
  const [invite, setInvite] = useInviteFor(memo);
  const [status, setStatus] = useState("");
  const [paste, setPaste] = useState(""); // kept here, so a pasted code survives a switch to another way and back
  const duels = useDuelEntries();
  const retired = useRetiredCodes(duels.map((duel) => duel.code));
  const createInvite = async () => {
    const body: Invite = { id: newDuelId(), seed: newSeed(), host: mine, hostName: cleanName(myName, "Field Agent"), hostOrders: orders, rulesVersion: RULES_VERSION, edition: matchEdition("friend"), ...(memo ? { memo } : escalateByLink ? { escalate: true as const } : {}) };
    const code = await encodeInvite(body);
    setInvite({ id: body.id, code });
    fileDuel({ id: body.id, names: [body.hostName, "?"], fighters: [mine, ""], mySeat: 0, code, status: "invited", draft: true, winner: null, updatedAt: new Date().toISOString() });
  };
  // Phones show one way to play at a time under three tabs (owner call LP-8): Pass & play, By link, Open invite (short enough to share one row at 320px).
  const phone = useMediaQuery("(max-width: 760px), (max-height: 500px) and (orientation: landscape)");
  const [way, setWay] = useState<FriendWay>(readWay);
  const chooseWay = (next: FriendWay) => { setWay(next); keepWay(next); };
  const shows = (id: FriendWay) => !phone || way === id;
  return <>
    {phone && <FriendSlot to="head"><FriendWays value={way} onChange={chooseWay} /></FriendSlot>}
    <PostcardDuels duels={duels} retired={retired} />
    <div className="friend-columns">
      {shows("table") && <PassAndPlayPanel memo={memo} panel={wayPanel(phone, "table")} />}

      {shows("link") && <section className="friend-panel" aria-labelledby="postcard-title" {...wayPanel(phone, "link")}>
        <span className="eyebrow">Any distance · no account</span>
        <h2 id="postcard-title">Postcard duel</h2>
        <p>Play by link, over minutes or days. Send an invite in any chat; after that, each move comes back as a postcard link that holds the whole match.</p>
        {!invite && <>
          <label className="friend-name">Your name on the postcard<input value={myName} maxLength={24} onChange={(event) => setMyName(event.target.value)} /></label>
          <FighterPicker label="You fight as" value={mine} onChange={setMine} />
          <OrdersChoice value={orders} onChange={setOrders} name="host-orders" />
          {!memo && <EscalateChoice checked={escalateByLink} onChange={setEscalateByLink} name="host-escalate" />}
        </>}
        {!invite ? <FriendSlot to="action"><button type="button" className="bout-fight" onClick={createInvite}>Write the invite <span aria-hidden="true">→</span></button></FriendSlot>
          : <div className="friend-invite">
            <p><b>Invite ready.</b> {cleanName(myName, "Field Agent")} fights as {byId.get(mine)?.name}. {orders === "auto" ? "Standing orders answer your defenses." : "Your friend sends back each defense decision."}</p>
            <p>When your friend accepts, their first postcard comes back to you.</p>
            <div className="friend-postcard-actions"><button type="button" className="button primary" onClick={() => handOff(invite.id, shareLink(linkFor(invite.code), inviteText(myName)), setStatus)}>Share invite</button><button type="button" className="button" onClick={() => handOff(invite.id, copyLink(linkFor(invite.code)), setStatus)}>Copy link</button><button type="button" className="button ghost" onClick={() => { setInvite(null); setStatus(""); }}>Edit and make a new link</button></div>
            <label className="friend-postcard-link"><span>Or copy the link</span><input readOnly value={linkFor(invite.code)} onFocus={(event) => event.currentTarget.select()} onCopy={() => markInviteSent(invite.id)} /></label>
            <p role="status" aria-live="polite">{status}</p>
          </div>}
      </section>}
    </div>

    {shows("open") && <OpenInvite phone={phone} paste={paste} setPaste={setPaste} />}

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
    <FighterPicker label="You fight as" value={mine} onChange={setMine} />
    <OrdersChoice value={orders} onChange={setOrders} name="guest-orders" />
    {invite.memo && <MemoCard memo={invite.memo} eyebrow="Their house memo" className="friend-memo" />}
    {!invite.memo && invite.escalate === true && <p className="friend-house-rule"><b>House rule: Escalate to HR.</b> Either of you may double the stakes at the start of your turn; the other signs or settles.</p>}
    <FriendSlot to="action"><button type="button" className="bout-fight" onClick={accept}>Accept and fight <span aria-hidden="true">→</span></button></FriendSlot>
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
  // Upright phones: one screen (friends-screen.tsx), its head and action rows hosts the desk's pieces portal into.
  // Keyed by the address: the desk and each code are their own history entry, so each gets its own body and its own
  // scroll memory (Back to the desk finds its place; a challenge opens at its top).
  const { screen, slots, setHead, setAction } = useFriendScreenSlots();
  return <main className={`page-shell shell friends-page${screen ? " is-screen" : ""}`} aria-labelledby="friends-title">
    <FriendScreenProvider value={slots}><PfScreen key={code ?? "desk"} head={screen ? <div ref={setHead} className="friend-screen-head" /> : undefined} action={screen ? <div ref={setAction} className="friend-screen-action" /> : undefined}>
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
    </PfScreen></FriendScreenProvider>
  </main>;
}
