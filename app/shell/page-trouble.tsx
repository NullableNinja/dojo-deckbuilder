// The notice a page shows when it failed to render (app/shell/page-guard.tsx). It reuses the shell's loading panel, so it
// reads the same in light and dark, with direct links to saved activities.
import { SavedActivityLinks } from "./saved-activity-links";

export default function PageTrouble() {
  return <section className="mat-loading paper-stack" role="alert">
    <span className="eyebrow">Department memo</span>
    <h2>This page hit a snag</h2>
    <p>Something on this page could not be read. Your career and saved settings are safe on this device.</p>
    <div className="load-failure-actions"><a className="button primary" href="#home">Back to Home</a><button type="button" className="button" onClick={() => window.location.reload()}>Reload this page</button><SavedActivityLinks /></div>
  </section>;
}
