# Finish it in the chain pane: how to reproduce (#569)

`fc-probe.mjs` starts a Watch Auto-continue chain from a veteran save and waits for the Finish it offer, then prints how
much of each 44px choice button is inside the pane and the screen (`shownPx`) and the countdown line, and saves a shot.

    npm run build && npx vite preview --port 4173 --strictPort &
    # copy fc-probe.mjs into the repo's scripts/ folder (it imports ../scripts/measure/perf-audit.mjs), then:
    SEED=1 node scripts/fc-probe.mjs dark 844x390 shots/fc        # seeded: this chain reaches an offer at Floor 1
    SEED=1 node scripts/fc-probe.mjs light 844x390 shots/fc
    WAIT=alone SEED=1 node scripts/fc-probe.mjs light 390x844 x  # left alone: lets it play after about 10 s
    WAIT=tap SEED=1 node scripts/fc-probe.mjs dark 390x844 x     # tapped: the count stops, the offer waits

`SEED` replaces `Math.random` in the page with a seeded generator, so the run (and the offer) is the same every time.
