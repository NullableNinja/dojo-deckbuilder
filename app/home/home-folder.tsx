// Home's lower half on a phone (docs/design/pages/pages-plan.md, M9): the career stamp (and the ticket note while tickets
// wait), then one small folder of Bulletin · Card of the day · Forge Five, instead of five stacked sections. Larger
// screens keep the stacked Home.
import { BulletinBoard, bulletinHint } from "./bulletin-board";
import { BoosterTicketNote, CareerStamp } from "../career/career-stamp";
import { HomeForgeFive, useForgeFiveHint, useForgeFiveShown } from "../forge/forge-showcase";
import { HomeCardOfTheDay } from "./home-card-of-the-day";
import { PageTabs, usePageTab, type PageTab } from "../ui/page-tabs";
import "./home-folder.css";

/**
 * The Dojo Record said once (design.md §3): Home shows the shared career stamp, which links to the record in the
 * Collection, and the Booster Ticket note only while tickets wait.
 */
export function HomeRecord() {
  return <div className="home-record">
    <BoosterTicketNote />
    <CareerStamp />
  </div>;
}

type FolderTab = "bulletin" | "card" | "forge";

/** Bulletin · Card of the day · Forge Five as one folder; the Forge Five tab joins once Home would show it. */
export function HomeLowerFolder({ oriented, onBrowse, focusIncident }: { oriented: boolean; onBrowse: () => void; focusIncident?: boolean }) {
  const forgeShown = useForgeFiveShown(oriented);
  const forgeHint = useForgeFiveHint();
  const tabs: PageTab<FolderTab>[] = [
    { id: "bulletin", label: "Bulletin", hint: bulletinHint() },
    { id: "card", label: "Card of the day", hint: "New today" },
    ...(forgeShown ? [{ id: "forge" as const, label: "Forge Five", hint: forgeHint }] : []),
  ];
  const [chosen, choose] = usePageTab(tabs, "paper-fu-home-folder", focusIncident ? "bulletin" : undefined);
  const tab = tabs.some((entry) => entry.id === chosen) ? chosen : tabs[0].id;
  return <section className="shell home-folder" aria-labelledby="home-folder-title">
    <h2 id="home-folder-title" className="sr-only">Around the dojo</h2>
    <PageTabs id="home-folder" label="Around the dojo" tabs={tabs} value={tab} onChange={choose} className="home-folder-tabs">
      {tab === "bulletin" && <BulletinBoard inFolder focusIncident={focusIncident} />}
      {tab === "card" && <HomeCardOfTheDay onBrowse={onBrowse} inFolder />}
      {tab === "forge" && <HomeForgeFive oriented={oriented} inFolder />}
    </PageTabs>
  </section>;
}
