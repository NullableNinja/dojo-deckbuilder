# Page flags (speed/shell-flags)

Presentation is unchanged: page-wide CSS reads `data-shows-*` attributes instead of `:has()` on html, body or .site-frame.

- `after/`: home, ladder, play and forge, full page, at the six definition-of-done sizes, light and dark (veteran save).
  The before/after compare covered every route (24) × six sizes × both themes × both saves: 576 identical, 0 different.
- `states/`: the Ladder auto-battle reel (stepped), a match result and a passed Ladder run, at six sizes, both themes.
  168 state shots were compared before/after. The only differences were antialiasing on rotated stamps and the pack
  summary, and a rerun of the same build differs in the same places.
