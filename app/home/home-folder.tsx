// Home's lower half on a phone (docs/design/pages/pages-plan.md, M9): one small folder of Card of the day · Forge Five,
// instead of stacked sections. The Bulletin lives in the Desk (#bulletin, design study W2-03). Larger screens keep the
// stacked Home.
import { HomeForgeFive, useForgeFiveHint, useForgeFiveShown } from "../forge/forge-showcase";
import { HomeCardOfTheDay } from "./home-card-of-the-day";
import { PageTabs, usePageTab, type PageTab } from "../ui/page-tabs";
import "./home-folder.css";

type FolderTab = "card" | "forge";

/** Card of the day · Forge Five as one folder; the Forge Five tab joins once Home would show it. The Bulletin lives in the Desk (#bulletin, W2-03). */
export function HomeLowerFolder({ oriented }: { oriented: boolean }) {
  const forgeShown = useForgeFiveShown(oriented);
  const forgeHint = useForgeFiveHint();
  const tabs: PageTab<FolderTab>[] = [
    { id: "card", label: "Card of the day", hint: "Today's challenge" },
    ...(forgeShown ? [{ id: "forge" as const, label: "Forge Five", hint: forgeHint }] : []),
  ];
  const [chosen, choose] = usePageTab(tabs, "paper-fu-home-folder");
  const tab = tabs.some((entry) => entry.id === chosen) ? chosen : tabs[0].id;
  const view = <>
    {tab === "card" && <HomeCardOfTheDay inFolder />}
    {tab === "forge" && <HomeForgeFive oriented={oriented} inFolder />}
  </>;
  // One view needs no control to pick it: a lone segment reads as a button (app-feel H5), so it gets a section label.
  // The label is for sight only: the view's own heading already says "Card of the day", so a reader hears it once.
  if (tabs.length === 1) return <section className="shell home-folder">
    <p className="home-folder-label" aria-hidden="true">{tabs[0].label}</p>
    <div className="home-folder-panel">{view}</div>
  </section>;
  return <section className="shell home-folder" aria-labelledby="home-folder-title">
    <h2 id="home-folder-title" className="sr-only">Around the dojo</h2>
    <PageTabs id="home-folder" label="Around the dojo" tabs={tabs} value={tab} onChange={choose} className="home-folder-tabs">{view}</PageTabs>
  </section>;
}
