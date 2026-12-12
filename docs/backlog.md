# Owner backlog (queued Dec 12)

Owner, Dec 12: "OK, given that 52 hours = ~ 1.75 hours, we're going to need more work, so queue this up please for when you're done with what's on the plate ... Please use this order for the backlog, and anything that we add to the queue will come before these items".

Rule: anything the owner adds later goes **before** these, unless the owner says otherwise (item 6 was added at the end on purpose). Within this list, keep this order.

| # | Item | Plan | Status |
|---|---|---|---|
| 1 | **Full site audit for mobile.** Find anything that isn't mobile friendly and open a review on it. | Every route, sheet, dialog and state at 360/375/390/430 and tablet, light and dark, new and veteran saves; a findings review (screenshots, severity, owner-readable) published for the owner, then fixes in small batches. | started Dec 12 (mobile-audit) |
| 2 | **10 new ideas from similar games and concepts, with prototypes.** | Research comparable games and concepts, pick 10 ideas that fit Paper-Fu, build a clickable prototype of each (dev-only, no engine changes), gallery for the owner to pick. | queued |
| 3 | **Find bugs in the code and fix them.** | Multi-angle bug hunt (static review, tests, seeded match fuzzing, browser runs), adversarially verified, fixed with regression tests. Starts once the First Printing retirement has landed, so we don't fix code that's being deleted. | queued |
| 4 | **Gameplay logic issues.** | Rules vs engine vs card text vs UI consistency; seeded simulations for exploits, softlocks, impossible states and balance outliers; fixes in canonical data plus generic resolvers. | queued |
| 5 | **Clean Code pass over the whole codebase** (the `martin-clean-code` skill). | Last, in a quiet window when few branches are open, file by file in small behaviour-preserving batches with tests green, so it doesn't collide with feature work. | queued |
| 6 | **Custom rules builder ("Office Memos") for games with friends.** Advanced players build controlled custom rules from closed menus (When / if / then / for), reusing the Card Forge machinery. Owner: "the ability to create new rules that you can use as custom rules when you're playing with against friends ... it wouldn't be full custom, it would still be very controlled" and "add it at the end this time because I think that the other things in the backlog take higher priority". | Gallery first (builder + "Memo in effect" mat stamp), then build: rules as canonical data on existing effect ops, caps, no card-ID targeting, ~200 seeded sims per memo (reject softlocks, flag >80% one side), share codes re-validated on open, no Merit or level from custom-rule matches. | queued (last, by owner's choice) |
