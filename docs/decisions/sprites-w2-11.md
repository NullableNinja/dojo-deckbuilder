# Decisions: W2-11, Play ticket rows

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| W2-11-1 | Collection is the ticket's fourth row | "Cards · My Collection (earns Merit)" (or "Open Dojo (earns nothing)") sits under Game, Rules and Opponents, drawn like them, replacing the separate collection line under the ticket. Learn and the Play desk keep their line (`CollectionMode`). Reason: one place for every choice the match makes; the earning rule reads as a choice, not a footnote. | Claude (sprites lane) | Done |
| W2-11-2 | The Cards row is labelled "Settings ›", not "Change" | It leaves the page for Settings, so it says where it goes (the study's PLAY-3 note: its link leaves the page). A sheet would duplicate the Settings control. Before a career exists it is a plain row with no link, as before. | Claude (sprites lane) | Done |
| W2-11-3 | "Change" everywhere a row opens a sheet | The Rules row said "Edit rules"; it now says "Change" like Game (and "Change fighter"). | Claude (sprites lane) | Done |
| W2-11-4 | Portrait touch tablets get the ticket, capped at 560px | The phone switch in `app/play/play-setup.tsx` adds `(max-width: 1100px) and (orientation: portrait) and (pointer: coarse)`: a presentation-only media query (same component, same props, same contracts). The ticket is centred at 560px plus 16px gutters via `max-width` (the setup shell sets `width`). Landscape tablets and desktops keep the desk; landscape phones keep their three-column ticket. | Claude (sprites lane) | Done |
