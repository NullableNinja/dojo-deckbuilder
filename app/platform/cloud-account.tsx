// Your saves: the account, short. Sign-in and the account itself live on the back of the Field Agent ID card (the Badge
// Office, app/career/badge-office-view.tsx), so there is one sign-in experience; this card says where the file lives and opens
// the ID card at the right step. Only rendered when the build has cloud settings (app/platform/cloud-config.ts). Inside a frame
// it offers no account button at all, only the way to the game's own tab.
import { badgeAccount, badgeWord } from "./agent-badge";
import { cloudEnabled, framedPage } from "./cloud-config";
import { useCloudStatus } from "./cloud-runtime";
import { openIdCard } from "../career/id-card-events";

export function CloudAccount() {
  const status = useCloudStatus();
  if (!cloudEnabled) return null;
  const framed = framedPage();
  const account = badgeAccount({ configured: cloudEnabled, framed, state: status.state });
  const lines = {
    local: ["Saved on this device", "This build has no sign-in."],
    framed: ["Open Dojo Deckbuilder in its own tab", "Sign-in and account buttons are switched off inside another site's frame."],
    out: ["Keep your progress safe", "Your progress lives only in this browser. Sign in once and it follows you to every device."],
    in: ["On file", status.email ? `Signed in as ${status.email}. Your progress syncs after each change.` : "Your progress syncs after each change."],
    attention: ["On file · needs a look", status.message ?? "Your progress is safe here; syncing will try again."],
  }[account];
  return <article className="save-card cloud-account" data-account={account} aria-labelledby="cloud-account-title">
    <span className="cloud-account-stamp" aria-hidden="true">{badgeWord(account, status.state)}</span>
    <h3 id="cloud-account-title">{lines[0]}</h3>
    <p>{lines[1]}</p>
    {account !== "framed" && account !== "local" && <div className="save-actions"><button type="button" className={account === "out" ? "button primary" : "button ghost"} onClick={() => openIdCard({ face: "back" })}>{account === "out" ? "Sign in on your ID card" : "Open your ID card"}</button></div>}
  </article>;
}
