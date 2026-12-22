# Ladder run-end bar: decisions

| Decision | Reason | Who | Status |
|---|---|---|---|
| The locked mode in the run-end bar is a centred, wrapping label | At 360–390px "Personnel Files / Opens at Clearance Level 3" kept its intrinsic width and spilled over "Run it back on orders". It stays a quiet label (not a button), now centred in its grid cell with min-width 0 and overflow-wrap so it wraps inside its own cell; 44px tall to match its neighbour. CSS only, both themes. | Claude (ladder/run-end-bar) | Done |
