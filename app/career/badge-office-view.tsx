// The Badge Office on the back of the Field Agent ID card (docs/design/nav-shell/plan.md, M6): sign-in and the account,
// in one place. app/career/badge-office.ts decides the step; this draws it and runs the cloud actions. The rules of
// app/platform/cloud-account.tsx hold: a build without cloud settings shows only "Saved on this device", a framed page never
// shows a sign-in, Sign out or Delete button, social buttons follow VITE_AUTH_PROVIDERS, and nothing reads a key.
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { deleteEnabled, emailProblem, maskedEmail, officeStep, resendLabel, resendLeft, socialButtons, type OfficeAction, type OfficeStep } from "./badge-office";
import { cloudConfig } from "../platform/cloud-config";
import { answerGuestOffer, deleteCloudAccount, downloadCloudData, emailSignInLink, signInWith, signOut, syncNow, type CloudStatus } from "../platform/cloud-runtime";
import { playerMessage } from "../ui/player-message.ts";

const PROVIDER_NAMES: Record<string, string> = { google: "Google", discord: "Discord", email: "an e-mail link" };
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** The name of the file "Download my data" saves, dated today. */
const cloudDataFileName = () => `dojo-deckbuilder-cloud-data-${new Date().toISOString().slice(0, 10)}.json`;

function saveJson(value: unknown, name: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type Props = {
  configured: boolean;
  framed: boolean;
  status: CloudStatus;
  signedIn: boolean;
  action: OfficeAction;
  onAction: (action: OfficeAction) => void;
  /** The level and card count for the pitch, or null for a new player (no numbers then). */
  progress: { level: number; cards: number } | null;
  onSaves: () => void;
  onDone: () => void;
  /** The step drawn, so the card can stamp the mini photo to match. */
  onStep?: (step: OfficeStep) => void;
};

export function BadgeOffice(props: Props) {
  const { status } = props;
  const step = officeStep({ configured: props.configured, framed: props.framed, state: status.state, signedIn: props.signedIn, action: props.action, offerWaiting: status.offerWaiting });
  useEffect(() => { props.onStep?.(step); }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Each new step is announced by moving focus to its title (the card's back is a dialog page of its own).
  useEffect(() => { window.requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true })); }, [step]);
  const title = (text: string) => <h3 className="office-title" id="office-title" ref={titleRef} tabIndex={-1}>{text}</h3>;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (work: () => Promise<unknown>, after?: OfficeAction) => {
    setBusy(true); setError(null);
    try { await work(); if (after !== undefined) props.onAction(after); } catch (reason) { setError(playerMessage(reason, "That did not work. Try again.")); } finally { setBusy(false); }
  };

  switch (step) {
    case "local": return <>{title("Saved on this device")}<p className="office-why">This copy of the game has no sign-in. Your progress lives in this browser; a save file is your backup.</p><div className="office-row"><button type="button" className="button primary" onClick={props.onSaves}>Your saves</button></div></>;
    case "framed": return <>{title("Open Dojo Deckbuilder in its own tab")}<p className="office-why">Another site is showing this page in a frame, so sign-in and account buttons are switched off here. Open the game in its own tab to sign in.</p></>;
    case "pitch": return <Pitch {...props} title={title} busy={busy} error={error} run={run} />;
    case "sent": return <Sent {...props} title={title} busy={busy} error={error} run={run} />;
    case "senderror": return <>{title("The link didn't go out")}<div className="office-callout is-ember" role="alert"><b>{status.message ?? "No connection right now."}</b><span>Your progress is safe here. Try again in a moment.</span></div><div className="office-row"><button type="button" className="button primary" onClick={() => props.onAction(null)}>Try again</button></div></>;
    case "linking": return <>{title("Filing your agent")}<p className="office-why">One moment. Don't close this tab.</p></>;
    case "offer": return <Offer {...props} title={title} busy={busy} error={error} run={run} />;
    case "merged": return <>{title("Welcome back, Agent")}<p className="office-why">This device and your file are now one record.</p>
      <dl className="office-kv"><div><dt>Level, Merit and cards</dt><dd>The higher counts and every card from both</dd></div><div><dt>Everything else</dt><dd>The newest copy is kept</dd></div></dl>
      <button type="button" className="button primary office-block" onClick={props.onDone}>Back to the dojo</button></>;
    case "welcome": return <>{title("You're on file")}<p className="office-why">From now on your progress files itself after every change, on every device you sign in on.</p><button type="button" className="button primary office-block" onClick={props.onDone}>Back to the dojo</button></>;
    case "failed": return <>{title("That link didn't work")}<div className="office-callout is-ember" role="alert"><b>It may have expired, been used already, or opened in a different browser.</b><span>Your progress on this device is safe.</span></div><button type="button" className="button primary office-block" onClick={() => props.onAction(null)}>Send a new link</button></>;
    case "account": return <Account {...props} title={title} busy={busy} error={error} run={run} />;
    case "delete": return <Delete {...props} title={title} busy={busy} error={error} run={run} />;
    case "shredded": return <>{title("Account deleted")}<p className="office-why">Your sign-in, your cloud save and the account's progress on this device are gone. Progress from before you signed in stays here.</p><button type="button" className="button primary office-block" onClick={props.onDone}>Back to the dojo</button></>;
  }
}

type StepProps = Props & { title: (text: string) => ReactNode; busy: boolean; error: string | null; run: (work: () => Promise<unknown>, after?: OfficeAction) => Promise<void> };

let lastEmail = "";
let sentAt: number | null = null;

function Pitch({ title, busy, error, run, status, progress, onAction }: StepProps) {
  const [email, setEmail] = useState(lastEmail);
  const [problem, setProblem] = useState<string | null>(null);
  const fieldId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const providers = socialButtons(cloudConfig?.providers ?? []);
  const send = (event: FormEvent) => {
    event.preventDefault();
    const issue = emailProblem(email);
    setProblem(issue);
    if (issue) { inputRef.current?.focus(); return; }
    lastEmail = email.trim();
    void run(async () => { try { await emailSignInLink(lastEmail); sentAt = Date.now(); onAction("sent"); } catch (reason) { onAction("senderror"); throw reason; } });
  };
  return <>
    {status.message && status.state === "signed-out" && <div className="office-callout is-ember" role="status"><b>{status.message}</b><span>Your progress on this device is safe.</span></div>}
    {/* UX-12: a short header, then the e-mail field and its 48px button straight under the title; what syncs comes after. */}
    {title("Put your agent on file")}
    <p className="office-why"><b>Keep your progress safe on every device.</b></p>
    {providers.length > 0 && <><div className="office-providers">{providers.map((provider) => <button key={provider} type="button" className="button ghost office-block" disabled={busy} onClick={() => void run(() => signInWith(provider))}>Continue with {PROVIDER_NAMES[provider]}</button>)}</div><p className="office-or" aria-hidden="true">or</p></>}
    <form className="office-field" onSubmit={send} noValidate>
      <label htmlFor={fieldId}>{providers.length ? "E-mail me a link instead" : "Your e-mail"}</label>
      <input ref={inputRef} id={fieldId} type="email" inputMode="email" autoComplete="email" maxLength={254} placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} aria-invalid={problem ? true : undefined} aria-describedby={problem ? `${fieldId}-problem` : undefined} />
      {problem && <span className="office-error" id={`${fieldId}-problem`} role="alert">{problem}</span>}
      {error && <span className="office-error" role="alert">{error}</span>}
      <button type="submit" className="button primary office-block" disabled={busy}>{busy ? "Sending…" : "E-mail me a sign-in link"}</button>
    </form>
    <section className="office-syncs" aria-labelledby={`${fieldId}-syncs`}>
      <h4 id={`${fieldId}-syncs`}>What syncs</h4>
      <ul className="office-onfile"><li>Level &amp; Merit</li><li>Cards &amp; packs</li><li>Story &amp; Ladder</li><li>Settings</li></ul>
      <p className="office-fine">{progress ? `Right now Level ${progress.level}${progress.cards ? ` and ${progress.cards.toLocaleString()} cards` : ""} live only in this browser.` : "Been here before? Signing in brings your file to this device."}</p>
    </section>
    <p className="office-fine">No password, ever. Nothing leaves this device until you sign in.</p>
  </>;
}

/** The guest's progress, offered once to the first account signed in on this device (app/platform/account-slots.ts). */
function Offer({ title, busy, error, run, progress }: StepProps) {
  return <>
    {title("Bring this device's progress into this account?")}
    <p className="office-why">{progress ? `This browser holds progress from before you signed in: Level ${progress.level}${progress.cards ? ` and ${progress.cards.toLocaleString()} cards` : ""}.` : "This browser holds progress from before you signed in."} You're asked once.</p>
    <dl className="office-kv">
      <div><dt>Yes, bring it</dt><dd>It joins your account: the higher counts and every card from both, the newest copy of everything else</dd></div>
      <div><dt>No, keep it apart</dt><dd>Your account opens with its own save. This progress stays on this device and comes back when you sign out</dd></div>
    </dl>
    {error && <p className="office-error" role="alert">{error}</p>}
    <div className="office-row" role="group" aria-labelledby="office-title">
      <button type="button" className="button primary" disabled={busy} onClick={() => void run(() => answerGuestOffer(true))}>Yes, bring it</button>
      <button type="button" className="button ghost" disabled={busy} onClick={() => void run(() => answerGuestOffer(false))}>No, keep it apart</button>
    </div>
    <p className="office-fine" role="status">{busy ? "Filing your answer…" : "Nothing syncs until you choose."}</p>
  </>;
}

function Sent({ title, onAction }: StepProps) {
  const [now, setNow] = useState(Date.now());
  const left = resendLeft(sentAt, now);
  useEffect(() => { if (!left) return; const tick = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(tick); }, [left]);
  const [again, setAgain] = useState<string | null>(null);
  const resend = () => { setAgain(null); emailSignInLink(lastEmail).then(() => { sentAt = Date.now(); setNow(Date.now()); setAgain("Sent again."); }, () => onAction("senderror")); };
  return <>
    {title("Check your inbox")}
    <p className="office-why">We sent a sign-in link to <b>{lastEmail}</b>.</p>
    <div className="office-callout"><b>Open the link in this same browser, on this device.</b><span>A link opened in a different browser or app can't finish signing in. It works once and expires soon.</span></div>
    <div className="office-row">
      <button type="button" className="button ghost" disabled={left > 0} onClick={resend}>{resendLabel(left)}</button>
      <button type="button" className="office-quiet" onClick={() => onAction(null)}>Use a different e-mail</button>
    </div>
    <p className="office-fine" role="status">{again ?? "Nothing there? Check spam or promotions. You can keep playing; this card can close."}</p>
  </>;
}

const STATUS_WORDS: Record<string, [string, string]> = {
  synced: ["Synced", "Your progress files itself after each change."],
  working: ["Filing…", "Syncing now."],
  offline: ["Offline", "No connection right now. Your progress is safe here and files itself when you're back online."],
  attention: ["Needs a look", "We'll try again shortly: the higher counts and every card are kept."],
};

function Account({ title, busy, error, run, status, onAction }: StepProps) {
  const [chip, line] = STATUS_WORDS[status.state] ?? STATUS_WORDS.synced;
  return <>
    {title("Your agent file")}
    <div className={`office-callout${status.state === "attention" ? " is-ember" : " is-brass"}`} role="status"><span className="office-chip">{chip}</span><span>{status.message ?? (status.state === "synced" && status.lastSynced ? `Last synced ${when(status.lastSynced)}. ${line}` : line)}</span></div>
    <div className="office-row">
      <button type="button" className="button primary" disabled={busy || status.state === "working"} onClick={() => void run(() => syncNow())}>{status.state === "attention" ? "Try now" : "Sync now"}</button>
      <button type="button" className="button ghost" disabled={busy} onClick={() => void run(signOut)}>Sign out</button>
    </div>
    <dl className="office-kv">
      <div><dt>Signed in with</dt><dd>{status.provider ? PROVIDER_NAMES[status.provider] ?? status.provider : "An e-mail link"}{status.email ? ` · ${maskedEmail(status.email)}` : ""}</dd></div>
      <div><dt>Your data</dt><dd>A copy of everything we keep <button type="button" className="office-quiet" disabled={busy} onClick={() => void run(async () => saveJson(await downloadCloudData(), cloudDataFileName()))}>Download</button></dd></div>
    </dl>
    <p className="office-fine">Signed in, the game also sends anonymous crash reports (no email or account details) so we can fix errors.</p>
    {error && <p className="office-error" role="alert">{error}</p>}
    <button type="button" className="office-quiet office-danger" onClick={() => onAction("delete")}>Delete my account…</button>
  </>;
}

function Delete({ title, busy, error, run, onAction }: StepProps) {
  const [understood, setUnderstood] = useState(false);
  const boxId = useId();
  return <>
    {title("Shred this file?")}
    <div className="office-lists">
      <div className="office-callout is-danger"><b>Goes for good</b><ul><li>Your sign-in</li><li>The save kept in the cloud</li><li>This account's progress on this device</li></ul></div>
      <div className="office-callout"><b>Stays</b><ul><li>Progress from before you signed in</li><li>Your save files</li></ul></div>
    </div>
    <button type="button" className="button ghost" disabled={busy} onClick={() => void run(async () => saveJson(await downloadCloudData(), cloudDataFileName()))}>Download my data first</button>
    <label className="office-check" htmlFor={boxId}><input id={boxId} type="checkbox" checked={understood} onChange={(event) => setUnderstood(event.target.checked)} />I understand this can't be undone.</label>
    {error && <p className="office-error" role="alert">{error}</p>}
    <div className="office-row">
      <button type="button" className="button primary" onClick={() => onAction(null)}>Keep it</button>
      <button type="button" className="button ghost office-danger" disabled={!deleteEnabled(understood, busy)} onClick={() => void run(deleteCloudAccount, "shredded")}>{busy ? "Deleting…" : "Delete my account"}</button>
    </div>
  </>;
}
