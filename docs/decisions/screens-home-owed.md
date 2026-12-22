# Screens: the Home items owed from the app-feel review (Dec 22, 2026)

In the #415 review the lead listed three Home items for later: the Story medallion's caption clipped with an ellipsis,
the same fighter shown several times on a veteran's first screens, and Home as a one-screen route once `.pf-screen` (#414)
landed. This branch builds on #415.

## SN-140: Story's medallion says a word or two

The Story Mode medallion showed the whole docket line ("Next on the docket: The Last Clean Casserole Dish") under a
90px disc, clamped to two lines, so it ended "The Last..". The docket now also carries a short `state` for places too
small for the title: "Next case", "Act II open", "In progress", "Night Shift", "Coming soon" or "All filed". The
medallion shows that state. Its link still reads the whole line to screen readers. The line itself, the receipt and
Story Mode's own note are unchanged. The Story lane owns `story-docket-words.ts`; the change only adds a field.

## SN-141: a face shows once on Home

The lead's review counted Gramma four times. It was really Auntie Parry three times (the lead card, the Daily Bout's
fighter and the Story protagonist), plus Gramma on the Quick Duel tile. Home now gives each picture slot its faces in
order of preference and shows each face once (`distinctFaces`, app/home/home-faces.ts):

- the lead card keeps its fighters (they are the point of the card);
- each Today's work medallion takes its own fighter if it is not already up, else its mode's Desk portrait (Daily Bout:
  the Today page's, Story: the Saga's);
- each tile takes its place's Desk portrait, else another place's.

Per review, Home picks every face in one pass as it draws (lead card, then Today's work, then the tiles), so no frame
ever shows a face twice. Every medallion, the Job Board and the Review included, falls back to its place's Desk portrait
and then to any other. The faces are compared by fighter picture, so different fighters may still share a look. On the veteran save every
picture on the screen is now a different fighter. The Daily Bout medallion's own fighter is still shown on its page.

## SN-142: Home is one screen on an upright phone

On a phone held upright (the `.pf-screen` query: up to 760px wide and at least 501px tall), Home is a `PfScreen`:

- the resource strip and the goal line are its head and stay put;
- the lead, the other saved runs, Today's work, the tiles, the Card of the Day folder and the coffee slip scroll in its
  body.

There is no pinned action row, because the lead card's button belongs to its card. One shared fix came with it: content
that loads as it nears view (`useNearViewport`) measured against the window, and the window's look-ahead margin does not
reach past a scrolling box's clipped edge, so the Card of the Day folder never loaded inside the screen. The hook now
watches against the nearest box that scrolls the element, and against the window when there is none (every page that is
not a phone screen, unchanged). Per review, it looks again after a resize: a phone turned before the folder loaded
otherwise kept watching a box that no longer scrolled, and the folder never loaded. scripts/check/phone-screens.mjs now
covers Home: the page stays still, the body scrolls to its end, and the folder loads after a turn either way round. The
turn check fails on the first fix and passes now. The coffee slip gets the folder's column width and spacing. The lobby's spacing is one property, `--home-lobby-gap`, so the goal line's pull-up and the
folder's 14px read the same inside and outside the screen. The page itself no longer scrolls,
so the Top button has nothing to do there (pf-screen.css already hides it), and the HOME tab's tap-to-top goes through
the one page-scroll path. Sideways phones and tablets lay Home out as before.
