# Decisions: AGENTS.md hygiene sweep, shell area

Folded into docs/owner-decisions.md by the lead at the end of the push.

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| HY-1 | The hygiene sweep goes area by area, each proven with a computed-style snapshot | For each area: accidental green outside the guard meaning, raw hex/rgb where a token has the same value, dead selectors, and a component styled from several files or layers. A family moves into one stylesheet its component imports, verbatim first (the snapshot must be identical), then cleaned (the snapshot may differ only in colour serialisation or values on hidden elements). Reason: the lead's sweep brief; the method that proved #195. | Claude (Daily Bout lane) | Done |
| HY-2 | Every Settings hero rule lives in app/shell/settings-hero.css | It was styled from globals.css (components and responsive), the SITE v4 poster lists shared with Quick Start, Search and the section header, app/shell/mobile-pages.css and app/shell/settings-record.css. Raw #fffaf0 becomes --pf-on-ink. Dead: the `.settings-hero-copy small` / `> div` colour (the hero has neither), and declarations always overridden. Snapshot: identical apart from colour serialisation. | Claude (Daily Bout lane) | Done |
| HY-3 | The shell keeps unlock-reveal's #fff7ea | No token has that value; swapping it for --pf-on-ink (#fffaf0) would change the colour. Left for a design call. | Claude (Daily Bout lane) | Open |
