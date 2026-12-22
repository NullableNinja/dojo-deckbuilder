# Screens: app feel, H1 and R2 (Dec 22, 2026)

The owner, Dec 21: "The interface FEELS like a webpage, it doesn't feel like a mobile app yet." The Screens audit listed
what reads like a website on Home, Play setup and the Result. The lead took two items ahead of the merged plan, as safe
whatever the plan says: H1 (the floating Top button) and R2 (the Result's text links).

## SN-127: on a phone, a bottom tab takes its pages back to the top (no floating Top button there)

A floating "↑ TOP" tab is a web-page habit, and on Home it sat over "Browse the Card Library". Phone apps go back to
the top when you tap the tab you are already under. The lead's review settled the details (Dec 22):

- **The tab you are under.** On its hub or on a deeper page it owns (Collection and Forge under Cards; Learn, Today,
  Fundamentals, Quick Start and Replay under Play; Personnel and Backstory under Story), a tap on a page scrolled down
  scrolls that page to its top and stays there. A tap at the top goes on to the tab's hub. It uses the one page-scroll
  path (`scrollPageTo`), which is instant under reduced motion. The rule is `tabTap` (app/shell/tab-tap.ts).
- **It says so.** Each tap that scrolls announces "Back to the top" in a polite live region.
- **Where Top goes.** On phones (upright up to 760px, and sideways) the Top button is hidden on every page a bottom tab
  owns. The root carries `data-route-owner` from the one place list, so the rule follows a page that moves.
- **Where Top stays.** The Desk's pages (Rules, Field Manual, Bulletin, Search) and the Field Agent's (Settings, Your
  saves) have no tab that scrolls them, so they keep Top on phones, exactly as before. The older rules stay too: Rules
  and the Field Manual hide it up to 600px, and pinned actions hide it.
- Tablets and desktops keep the button everywhere.

## SN-128: the Result opens its sheets from rows that end in a chevron

"HOW IT ADDS UP ›" was a small orange text link at the receipt's right edge, and the Incident Report folder ended in the
word "OPEN ›". In a phone app a tappable row ends in a chevron.

- The receipt's last line is now a full-width row: the label on the left in ink, an ember chevron on the right, a rule
  above, 48px tall, edge to edge of the receipt. Orientation's "Details" uses the same row. The receipt's torn, clipped
  edges would cut an outside focus ring, so the row draws its ring inside.
- The Incident Report folder was already one button. It now ends in the chevron only. Its accessible name still says
  "Open the report".

Light and dark use the same tokens (`--pf-ink`, `--pf-line`, `--pf-action-text`, `--pf-surface-dim` for the press),
so both themes change together.
