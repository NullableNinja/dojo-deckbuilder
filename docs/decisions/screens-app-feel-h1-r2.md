# Screens: app feel, H1 and R2 (Dec 22, 2026)

The owner, Dec 21: "The interface FEELS like a webpage, it doesn't feel like a mobile app yet." The Screens audit listed
what reads like a website on Home, Play setup and the Result. The lead took two items ahead of the merged plan, as safe
whatever the plan says: H1 (the floating Top button) and R2 (the Result's text links).

## SN-127: phones have no floating Top button

A floating "↑ TOP" tab is a web-page habit, and on Home it sat over "Browse the Card Library". Phone apps go back to
the top when you tap the tab you are already on. Ours already does: every bottom-bar tab navigates, and `goRoute`
(app/shell/companion-app.tsx) scrolls to the top. So on phones the button is hidden (upright up to 760px and sideways,
the same phone query as the pinned-action rule in app/ui/globals.css). Tablets and desktops keep it, where a scroll bar
and a mouse make the floating button a normal tool.

The phone-only hides it replaces are gone: Rules (≤600px), the Field Manual (≤600px), pinned actions on phones, and the
≤600px placement. The ≤860px hides (pinned actions, the Job Board, the Ladder reward, the Play ready bar) stay, because
they cover the small tablets the new rule leaves alone.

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
