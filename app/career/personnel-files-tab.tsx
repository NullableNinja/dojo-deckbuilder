// Personnel Files' Files tab (app/career/personnel-page.tsx): the fighter finder, the way to the nearest seal and the
// drawer of folders. On a phone held upright it is one screen (app/ui/pf-screen.tsx, app-feel A): the roster count and
// the finder head it, the drawer scrolls in the body as a grid of folders, and there is no action row (a folder is the
// action). A dossier opens over the screen, so Back from it finds the drawer where it was. Wider screens keep the
// page's flow and the drawer's sideways strip.
import { useMemo, useState } from "react";
import { RosterStrip } from "../play/roster-strip";
import { PfScreen, usePfScreen } from "../ui/pf-screen";
import type { LivingSave } from "./living-dojo";
import { ClosestSealLink, PersonnelFolder } from "./personnel-file-parts";
import type { Personnel } from "./personnel.ts";
import "./personnel-screen.css";

type Fighter = { catalogId: string; name: string };

/** The drawer's order: the files you have played lead, most recent first; the rest follow in drawer order. */
function useVisibleFighters(fighters: readonly Fighter[], personnel: Personnel, searchTerm: string) {
  return useMemo(() => {
    const matching = fighters.filter((fighter) => `${fighter.name} ${fighter.catalogId}`.toLowerCase().includes(searchTerm));
    const last = (id: string) => personnel.fighters[id]?.matches ? personnel.fighters[id].lastPlayed : "";
    return [...matching].sort((a, b) => (last(b.catalogId) > last(a.catalogId) ? 1 : last(b.catalogId) < last(a.catalogId) ? -1 : 0));
  }, [fighters, personnel, searchTerm]);
}

type Props = { fighters: readonly Fighter[]; personnel: Personnel; save: LivingSave; played: number; stories: number; open: string | null; onOpen: (id: string, from?: HTMLElement) => void; onShowSeals: () => void };

export function PersonnelFilesTab({ fighters, personnel, save, played, stories, open, onOpen, onShowSeals }: Props) {
  const [query, setQuery] = useState("");
  const searchTerm = query.trim().toLowerCase();
  const visible = useVisibleFighters(fighters, personnel, searchTerm);
  const screen = usePfScreen();
  const finder = <div className="reference-tools personnel-finder">
    <label className="search-box large"><span aria-hidden="true">⌕</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a fighter" aria-label="Find a fighter by name or file number" />{query && <button type="button" onClick={() => setQuery("")} aria-label="Clear fighter search">×</button>}</label>
    <span role="status">{visible.length} {visible.length === 1 ? "file" : "files"}</span>
  </div>;
  const drawer = <>
    {!searchTerm && <ClosestSealLink fighters={fighters} personnel={personnel} onShow={onShowSeals} />}
    {visible.length === 0 && <div className="empty-state"><strong>No matching files</strong><p>Try a fighter’s name or file number.</p></div>}
    {visible.length > 0 && <RosterStrip label={searchTerm ? `Files matching “${query.trim()}”` : `All ${fighters.length} files`} items={visible} itemKey={(fighter) => fighter.catalogId} wrapWide className="personnel-cabinet" renderItem={(fighter, index) => <PersonnelFolder fighter={fighter} slot={index % 3} record={personnel.fighters[fighter.catalogId]} save={save} lifted={open === fighter.catalogId} onOpen={onOpen} />} />}
  </>;
  if (!screen) return <>{finder}{drawer}</>;
  const head = <>
    <p className="personnel-screen-count" aria-hidden="true"><b>{searchTerm ? `${visible.length} of ${fighters.length}` : fighters.length} files</b> · {played} played · {stories}/{fighters.length} stories done</p>
    {finder}
  </>;
  return <PfScreen className="personnel-screen" head={head}>{drawer}</PfScreen>;
}
