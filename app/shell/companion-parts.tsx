// Pieces of the app shell (app/shell/companion-app.tsx) that draw one thing: the brand mark, the site footer, Back to
// top, and the extra rows on the Field Agent ID card (its install row among them).
import { CoffeeLink } from "../platform/support-links";
import { TimesheetMeter } from "../career/timesheet-meter";
import { openBeforeYouGo } from "../career/away-events";
import { paperScrollBehavior } from "../ui/paper-toast-context";
import { scrollPageTo } from "../ui/page-scroll";
import { promptInstall, useInstallOffer } from "./install-app.ts";
import { COLOPHON } from "./site-navigation";

export function BrandMark() {
  // Origami shuriken: the same mark as public/favicon.svg.
  return <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" rx="14" fill="#0e2943"/><path transform="translate(3 4)" fill="#050d17" opacity=".65" d="M21 21h22V3Zm22 0v22h18ZM43 43H21v18ZM21 43V21H3Z"/><g stroke="#17263a" strokeWidth="2.4" strokeLinejoin="round"><path d="M21 21h22L43 3Z" fill="#c84c35"/><path d="M43 21v22h18Z" fill="#fffaf0"/><path d="M43 43H21v18Z" fill="#c84c35"/><path d="M21 43V21H3Z" fill="#fffaf0"/><path d="M21 21h22v22H21Z" fill="#f0dca9"/><path d="M21 21 43 43M43 21 21 43" strokeWidth="1.6" opacity=".55"/></g></svg></span>;
}

/** "Install the app" on the Field Agent ID card: the browser's prompt where there is one, the Home Screen steps on iOS. */
function InstallAppRow() {
  const offer = useInstallOffer();
  if (offer === "prompt") return <button type="button" className="agent-card-link" onClick={() => { void promptInstall(); }}>Install the app <small>Its own icon and window</small> <span aria-hidden="true">↓</span></button>;
  if (offer === "ios") return <p className="agent-card-note">Install the app: tap Share, then <b>Add to Home Screen</b>.</p>;
  return null;
}

/** The rows under the ID card's face: today's Timesheet, reward history, Before you go, installing the app, the coffee link. */
export function AgentCardExtras({ onClose: closeCard }: { onClose: () => void }) {
  return <><TimesheetMeter className="agent-card-timesheet" /><a className="agent-card-link" href="#today/schedule/rewards" onClick={closeCard}>Reward history <span aria-hidden="true">›</span></a><button type="button" className="agent-card-link" onClick={() => { closeCard(); openBeforeYouGo(); }}>Before you go <small>Set up sparring while you're away</small> <span aria-hidden="true">›</span></button><InstallAppRow /><CoffeeLink variant="card" /></>;
}

/** The site's foot at desktop width: the brand and the colophon. */
export function SiteFooter() {
  return <footer className="site-footer"><div className="shell footer-inner"><div className="brand footer-brand"><BrandMark /><span><b>DOJO</b><em>DECKBUILDER</em></span></div><p>{COLOPHON.motto}</p><span>{COLOPHON.filing}</span></div></footer>;
}

/** Back to the top of a long page. */
export function BackToTop() {
  return <button className="back-to-top" onClick={() => scrollPageTo(0, paperScrollBehavior())} aria-label="Back to top"><span aria-hidden="true">↑</span><b>Top</b></button>;
}
