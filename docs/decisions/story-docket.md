# Decisions: story/docket-act-open (Story lane, RT-P4)

| ID | Decision | Why |
|---|---|---|
| RT-P4 | The first time Home's "Next on the docket" points into a new act (not the Saga's first act, and nothing in that act played yet), the line says so: "Act II is open: Ch 1 · Three Bodies, One Membership". The arc title stays as the detail line. Once the act is under way, the line is the plain docket again. Read from the spine; no arc or fighter is named in code | Retention audit (`docs/decisions/story-retention.md`, #247): the end of an act is the Saga's biggest "come back" beat, and Home is where a returning player lands. The words live in Story's `app/story/story-docket-words.ts`; Home (`app/home/home-work.tsx`) only renders `line` and `detail`, so `app/home/*` is unchanged and the Screens lane's lobby is untouched |
