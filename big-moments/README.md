# Big moments on Standing Orders: screenshots

From the ladder/big-moments PR. All shots at deviceScaleFactor 2, reduced motion, a veteran save, Brief view, the
default (recommended) orders on the first Auto-continue press.

- `bm-before-boss-<theme>-<size>.png`: the chain hands back before the Floor 1 boss. "Fight it yourself" (primary),
  "Auto-continue", "Take it from here".
- `bm-rare-find-<theme>-<size>.png`: a rare find handed back with its three offers fanned in the card (seed 1).
- `bm-sheet-<theme>-<size>.png`: Standing Orders with "Let orders decide everything" on; the stop toggles greyed.

Re-run (from a built site served by `npx vite preview --port 4173 --strictPort`):

    TARGET=before-boss DPR=2 node bm-probe.mjs dark 390x844 out/bm
    SEED=1 TARGET=rare-find DPR=2 node bm-probe.mjs light 360x800 out/bm
    SHEET=1 DPR=2 node bm-probe.mjs dark 844x390 out/bm
    SEED=1 TAP=1 TARGET=rare-find node bm-probe.mjs light 390x844 out/tap   # one tap takes; the chain picks up again
    TAP=1 TARGET=before-boss node bm-probe.mjs light 390x844 out/tap        # one tap opens the bout by hand
