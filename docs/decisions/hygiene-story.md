# Decisions: AGENTS.md hygiene sweep, story area

Folded into docs/owner-decisions.md by the lead at the end of the push. The method is HY-1 (docs/decisions/hygiene-shell.md).

| # | Topic | Decision | Who | Status |
| --- | --- | --- | --- | --- |
| HY-8 | The Story page's closing call to action lives in app/story/backstory-page.css | `.story-cta` (with its heading and its 860px and 600px steps) and `.story-page .eyebrow::before` were styled from globals.css; they move, in the same layers, into the stylesheet the Story page already imports. `.story-tape` goes (no markup). Snapshot (468 states: #story, #rules, #quickstart x 6 sizes x 2 themes): identical. Full-page shots of #story, both saves: 24 identical, 0 different. | Claude (Daily Bout lane) | Done |
| HY-9 | app/story/story.css waits | Its dead-class candidates are mostly built at run time (`is-${kind}`, `bt-${part.tone}`), and two open PRs (#247, #261) edit it. Checked again once they land. The story area has no accidental green and no raw hex that equals a token. | Claude (Daily Bout lane) | Open |
