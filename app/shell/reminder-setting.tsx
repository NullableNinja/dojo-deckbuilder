// Settings > Play > Reminders: the opt-in for one local notification a day about open work (app/today/use-app-reminders.ts).
// Off by default. Turning it on asks the browser for permission; a refusal leaves it off and says why.
import { useState } from "react";
import { remindersEnabled } from "../platform/local-toggle";
import { SettingChoice, SettingRow } from "./setting-rows";
import { softFailure } from "../platform/soft-failure";

type PermissionState = "unsupported" | NotificationPermission;
const permissionNow = (): PermissionState => (typeof Notification === "undefined" ? "unsupported" : Notification.permission);

const STATUS_WORDS: Record<PermissionState, string> = {
  unsupported: "This browser cannot show notifications, so Reminders stay off.",
  denied: "Notifications are blocked for this site. Allow them in your browser's site settings, then turn Reminders on.",
  default: "Your browser will ask once for permission.",
  granted: "Notifications are allowed.",
};


function ReminderSettings() {
  const on = remindersEnabled.use();
  const [permission, setPermission] = useState<PermissionState>(permissionNow);
  const turnOn = async () => {
    if (permission === "unsupported") return;
    const answer = permission === "granted" ? "granted" : await Notification.requestPermission().catch((error: unknown) => { softFailure("reminder-permission", error); return "denied" as const; });
    setPermission(answer);
    remindersEnabled.set(answer === "granted");
  };
  return <section className="settings-section paper-stack" aria-labelledby="reminders-title">
    <div className="settings-section-heading"><div><span className="eyebrow">Front desk</span><h2 id="reminders-title">Reminders</h2><p>At most one note a day, when you open the app (or come back to it after midnight) and something is still open: the Daily Bout, a Job Board contract, a parked run. It is a local notification from this device, not a server push, so nothing arrives while the app stays closed.</p></div></div>
    <div className="settings-choice-grid"><SettingChoice label="Reminders off" detail="No notifications" selected={!on} onClick={() => remindersEnabled.set(false)} /><SettingChoice label="Reminders on" detail="One a day, only with open work" selected={on} onClick={() => void turnOn()} /></div>
    <p className="settings-reminder-status" role="status">{STATUS_WORDS[permission]}</p>
  </section>;
}

/** The Reminders row on Settings > Play, with its controls in a sheet. */
export function ReminderRow() {
  const on = remindersEnabled.use();
  return <SettingRow label="Reminders" value={on ? "On · one a day" : "Off"} eyebrow="Front desk"><ReminderSettings /></SettingRow>;
}
