// The sign-in reminder on screen (docs/design/nav-shell/plan.md, M7): a memo from the Badge Office under the Field
// Agent badge, at the top of the screen (the auto-battle pop-up owns the bottom). It never takes focus and never
// interrupts: app/platform/signin-reminder.ts decides when, from the shell busy registry and the player's own input. Not now, ×
// and Escape snooze it and hand focus to the badge; Sign in opens the sign-in experience.
import { useEffect, useRef, useState, type RefObject } from "react";
import { cloudEnabled, framedPage } from "./cloud-config";
import { signedInHere, useCloudStatus } from "./cloud-runtime";
import { prefersReducedMotion, type ToastInput } from "../ui/paper-toast-context";
import { saveStorage, visitStorage } from "./save-store.ts";
import { domModalOpen, shellHolds } from "../shell/shell-busy";
import { ShellIcon } from "../shell/shell-icons";
import {
  POLL_MS, REMINDER_KEY, REMINDER_VISIT_KEY, ReminderTimer, VisibleClock, dontAskAgain, offersDontAsk, parseReminderRecord,
  reminderAllowed, reminderBlocker, reminderCopy, snoozeNotNow, snoozeSignedOut, snoozeToast, type ReminderProgress, type ReminderRecord,
} from "./signin-reminder";

const readRecord = (): ReminderRecord | null => { try { return parseReminderRecord(saveStorage.getItem(REMINDER_KEY)); } catch { /* storage blocked or the record unreadable: use the fallback */ return null; } };
const writeRecord = (record: ReminderRecord) => { try { saveStorage.setItem(REMINDER_KEY, JSON.stringify(record)); } catch { /* storage blocked: once per visit still holds */ } };
const clearRecord = () => { try { saveStorage.removeItem(REMINDER_KEY); } catch { /* storage blocked */ } };
let shownInMemory = false;
const shownThisVisit = () => { if (shownInMemory) return true; try { return visitStorage.getItem(REMINDER_VISIT_KEY) === "1"; } catch { /* storage blocked or the record unreadable: use the fallback */ return false; } };
const markShown = () => { shownInMemory = true; try { visitStorage.setItem(REMINDER_VISIT_KEY, "1"); } catch { /* storage blocked: kept in memory */ } };

/** Sign in from the memo, then the ID card closed unfinished: that counts as Not now, with no extra toast. */
export function snoozeAfterSignInClosed() {
  writeRecord(snoozeNotNow(readRecord() ?? parseReminderRecord(null), Date.now()).record);
}

const typingIn = (element: Element | null) => Boolean(element && (element.matches("input, textarea, select") || (element as HTMLElement).isContentEditable));

type Props = {
  progress: ReminderProgress | null;
  badgeRef: RefObject<HTMLElement | null>;
  onSignIn: () => void;
  onToast: (toast: ToastInput) => void;
};

export function SignInReminder({ progress, badgeRef, onSignIn, onToast }: Props) {
  const cloud = useCloudStatus();
  const [phase, setPhase] = useState<"waiting" | "showing" | "done">("waiting");
  const [stepAside, setStepAside] = useState(false);
  const [record, setRecord] = useState<ReminderRecord | null>(readRecord);
  const announced = useRef(false);
  const [announcement, setAnnouncement] = useState("");
  const signedIn = cloud.state !== "off" && cloud.state !== "signed-out";
  // One clock and one timer for the whole visit: changing pages or the memo stepping aside never resets them.
  const clockRef = useRef(new VisibleClock());
  const timerRef = useRef(new ReminderTimer());
  const lastInputAt = useRef(0);

  // Signed in anywhere: never again, and the snooze record goes. Signed out on purpose: three quiet days.
  const wasSignedIn = useRef(signedIn);
  useEffect(() => {
    if (signedIn) { clearRecord(); setPhase("done"); }
    else if (wasSignedIn.current && cloud.state === "signed-out") { const next = snoozeSignedOut(readRecord() ?? parseReminderRecord(null), Date.now()); writeRecord(next); setRecord(next); setPhase("done"); }
    wasSignedIn.current = signedIn;
  }, [signedIn, cloud.state]);

  useEffect(() => {
    if (phase === "done") return;
    const allowed = () => reminderAllowed({ configured: cloudEnabled, signedIn: signedInHere() || signedIn, framed: cloudEnabled && framedPage(), record: readRecord(), shownThisVisit: phase === "waiting" && shownThisVisit(), now: Date.now() });
    if (!allowed()) { setPhase("done"); return; }
    const clock = clockRef.current;
    const timer = timerRef.current;
    const input = () => { lastInputAt.current = Date.now(); };
    const events = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"] as const;
    for (const name of events) window.addEventListener(name, input, { passive: true, capture: true });
    clock.tick(Date.now(), document.hidden);
    const poll = window.setInterval(() => {
      const now = Date.now();
      const visible = clock.tick(now, document.hidden);
      const blocker = reminderBlocker({ holds: shellHolds(), domModal: domModalOpen(document), typing: typingIn(document.activeElement), hidden: document.hidden, lastInputAt: lastInputAt.current, now });
      const step = timer.step(visible, blocker, now);
      if (step === "show") {
        setStepAside(false);
        if (phase === "waiting") { markShown(); setPhase("showing"); }
      } else if (step === "hide" && phase === "showing") setStepAside(true);
    }, POLL_MS);
    return () => { window.clearInterval(poll); for (const name of events) window.removeEventListener(name, input, { capture: true }); };
  }, [phase, signedIn]);

  const copy = reminderCopy(progress);
  // Announced once, politely, the first time it shows.
  useEffect(() => {
    if (phase !== "showing" || stepAside || announced.current) return;
    announced.current = true;
    setAnnouncement(`${copy.title} ${copy.body}`);
  }, [phase, stepAside, copy.title, copy.body]);

  const focusBadge = () => {
    const badge = badgeRef.current;
    if (!badge) return;
    badge.focus({ preventScroll: true });
    if (prefersReducedMotion()) return;
    badge.classList.remove("is-pulse");
    void badge.offsetWidth;
    badge.classList.add("is-pulse");
    window.setTimeout(() => badge.classList.remove("is-pulse"), 1200);
  };
  const notNow = () => {
    const { record: next, days } = snoozeNotNow(readRecord() ?? parseReminderRecord(null), Date.now());
    writeRecord(next);
    setRecord(next);
    setPhase("done");
    onToast({ kind: "note", eyebrow: "Badge Office", title: "Not now, then", message: snoozeToast(days), duration: 6500 });
    focusBadge();
  };
  const never = () => {
    const next = dontAskAgain(readRecord() ?? parseReminderRecord(null));
    writeRecord(next);
    setRecord(next);
    setPhase("done");
    onToast({ kind: "note", eyebrow: "Badge Office", title: "We won't ask again", message: "Sign in any time from your ID card, top right.", duration: 5200 });
    focusBadge();
  };
  const signIn = () => { setPhase("done"); onSignIn(); };

  return <>
    <p className="sr-only" aria-live="polite">{announcement}</p>
    {phase === "showing" && <section className={`signin-memo${stepAside ? " is-aside" : ""}`} aria-labelledby="signin-memo-title" hidden={stepAside}
      onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); notNow(); } }}>
      <i className="signin-memo-tape" aria-hidden="true" />
      <div className="signin-memo-copy">
        <span className="eyebrow">Memo · Badge Office</span>
        <h2 id="signin-memo-title">{copy.title}</h2>
        <p>{copy.body}</p>
      </div>
      <div className="signin-memo-actions">
        <button type="button" className="button primary" onClick={signIn}>Sign in</button>
        <button type="button" className="button ghost" onClick={notNow}>Not now</button>
        {offersDontAsk(record) && <button type="button" className="signin-memo-never" onClick={never}>Don't ask again</button>}
      </div>
      <button type="button" className="signin-memo-close" onClick={notNow} aria-label="Close the sign-in memo"><ShellIcon name="close" size={16} /></button>
    </section>}
  </>;
}
