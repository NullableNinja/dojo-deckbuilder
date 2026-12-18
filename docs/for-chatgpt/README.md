# For ChatGPT: the running list

> **Dec 18:** the live queue is now [ACTIVE-REQUESTS.md](ACTIVE-REQUESTS.md). This file is the archive of the Dec 11-12
> requests; ACTIVE-REQUESTS.md §4 says which are still live.

This is the owner's running list of requests for ChatGPT, the card writer, story writer and artist. Claude keeps it
current. ChatGPT is free to work now, so the owner sends requests in the priority order below rather than in weekly
batches. The message to paste into ChatGPT is [PROMPT-round-2.md](PROMPT-round-2.md).

Status values:
- `ready` means the request can be sent.
- `drafting` means it is still being written.
- `sent` means the owner has sent it.
- `done` means the work has come back and is in the game.

| # | Request | File | Status | Added |
|---|---|---|---|---|
| 1 | Printing 2.5 errata: fixes for the three Second Printing cards that cannot run (4th candidate: Librarian Lin, owner to confirm) | [printing-2.5-card-fixes.md](printing-2.5-card-fixes.md) | ready | Dec 11 |
| 2 | Story Mode v2 asset list: backgrounds, board art, space icons, dice and wheel, peg, event art, title cards, extra sprite poses (first: Some guy named Steve's sprites) | [../story-mode-asset-requests.md](../story-mode-asset-requests.md) | ready | Dec 11 |
| 3 | Story Mode v2 story package format: how to deliver the script, arcs, chapters, events and world changes so they drop in without code (an example package is in tests/fixtures/story-packages/late-shift/) | [../story/story-package-guide.md](../story/story-package-guide.md) | ready | Dec 11 |
| 4 | Card frame art for the new shape-language card faces (type icons, badge silhouettes, spine edges, textures, tape, stamp; now including Location, Fighter, Reaction and Junk pieces) plus 24 card backs (12 existing repainted, 12 new) | [card-frame-and-backs.md](card-frame-and-backs.md) | ready | Dec 11 |
| 5 | The four Fundamentals examiners (the Dummy, Alice, Bob, the Formless) as playable level-30 fighters (ids DDB-CHR-CORE-042..045 reserved at level 30): Personnel Files, Second Printing fighter cards, voice lines, banter, poses | [fundamentals-examiners-fighters.md](fundamentals-examiners-fighters.md) | ready | Dec 11 |
| 6 | Signature moves: each fighter's own Signature Guard (50 Momentum) and Signature Super (100 Momentum, a real martial-arts technique), in waves; also a rules name for the guard ("Cover Up" is taken) | [signature-moves.md](signature-moves.md) | ready | Dec 11 |
| 7 | Story Mode v2: four seasonal event sets (winter party, spring clean, Halloween copier, summer picnic) as `events/sets/<id>.json`. Its rewrite pass (part 1) moved to #9 with today's counts | [story-events-and-seasonal.md](story-events-and-seasonal.md) | ready | Dec 11 |
| 8 | Speed and Tempo tuning: re-price the eleven Second Printing Speed-4 fighters one card at a time, and fix two cards' Tempo wording (Skylight Pitch Terrace, Disco Dojo Dan) | [speed-tempo-tuning.md](speed-tempo-tuning.md) | ready | Dec 12 |
| 9 | Story round 2: the editing pass on Story Mode v2, act by act. Now: Act I (145 chapter events, 60 global and 12 Act I events, 53 perks, 16 Desk Items, 5 dice, 8 Torn Pages and the other chapter strings; 62 `Draft:` lines). Later: the 41 fighters' Classic campaigns as v2 arcs (39 new arcs) as they are generated, then the Renewal Hearing final arc | [story-round-2.md](story-round-2.md) | ready | Dec 12 |
| 10 | New-feature writing for the Great Cleanup: Lost Property, Memo of the Day, Pay Grades, Hiring Round, Redo the Meeting, Lost & Found, Today and the Contract of the Day, Job Board contracts, Former Employees, Hit Your Numbers, Escalate to HR, Office Pool, Department Rivalry, and optional stamp and emblem art | [new-features-content.md](new-features-content.md) | ready | Dec 12 |

## Round 2 (Dec 12)

Every request above was checked against main on Dec 12 and corrected:
- **One printing.** The First Printing is retired. Canonical card data is `content/editions/second-printing/`
  (sources in its `source/` folder). The ten Second Printing statuses are allowed everywhere.
- **Combos** are learned at Belt drafts (1 of 3, at most 2 known) or by a Breakthrough offer, and cost 100 Momentum.
  There is no Combo Deck and no Combo station at Ascend (Ascend is Buy, then Belt).
- **Repo cleanup.** `redesign/`, `review/`, `qr/` and `playground/` were deleted. [../repo-map.md](../repo-map.md) says
  where every kind of file goes.
- **Story v2 is the only Story.** The 41 fighters' Classic campaigns become v2 arcs: 39 new arcs, since Parry and
  Bento already have theirs (generator being built; invented copy is marked `Draft:`). The Renewal Hearing is the
  final arc; Night Book replays fold into the Highlight Binder; Story's Supply Closet becomes Lost Property (decided,
  being built).
- **Vocabulary.** One canonical list of which words belong to which mode: [PROMPT-round-2.md](PROMPT-round-2.md) §3
  rule 7. The request files link to it instead of repeating it.
- **Card data.** [card-data-round-2.md](card-data-round-2.md) holds the current fields of every card that #1 and #8
  name, so ChatGPT never opens the 1.7 MB `cards.json`.
- **Links for ChatGPT.** The repository is public. Use
  `https://github.com/NullableNinja/dojo-deckbuilder/blob/main/<path>` to read a file and
  `https://raw.githubusercontent.com/NullableNinja/dojo-deckbuilder/main/<path>` for its raw text. The #10
  prototypes are on the branch `ideas-10`:
  `https://github.com/NullableNinja/dojo-deckbuilder/blob/ideas-10/app/ideas-lab/<file>`. If the repository moves
  to `NullableNinja/dojo-deckbuilder`, change the links; the `-v2` repo becomes a read-only archive.

**Suggested send order:** #9 Batch 1 (Story, Act I) → #1 → #8 → #6 waves 0-1 → #10 items 2-7 → #5 → #9 Batch 2 →
#7 → #10 items 8-15 → #2 → #4 with #10 item 16. #9 Batches 3-4 follow as each Classic act and the Hearing land.

**Open questions for the owner before sending:**
- #1 item 4: may Librarian Lin's ability be rewritten? (It refers to the Combo Deck and does nothing today.) The
  prompt's first lines say "Librarian Lin: skip"; change it to "Lin: yes" before pasting if the answer is yes.
- #6 and #10: the fighter career "Grade" vs the Ladder's "Pay Grades"; the Ladder's Quota "Perks" vs Story's perks.

## How to add to this list

Every team that needs writing or art from ChatGPT adds a row here and a file in this folder. A request file has four parts:

1. What we need back, and in what format.
2. The background and the constraints.
3. Our recommendation and the alternatives.
4. The exact file names, paths and sizes for any art.
