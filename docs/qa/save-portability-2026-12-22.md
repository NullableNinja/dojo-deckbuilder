# Not losing your save: can a player without an account move their save? (Dec 22)

From the case study's gap list. The question: can a player who isn't signed in (or is on a build with no sign-in) take their progress to another device, and keep it safe on this one? I audited it by code read on main @ 94956f11, and checked it in the browser on a local build and on the live site.

## Answer: yes, by hand; nothing keeps it safe for them

**Moving a save works.** Settings → "Your saves" (`#save`, which is also the Field Agent card's "Saves · File and code" button) offers two ways:

| Way | What it carries | How it travels |
|---|---|---|
| **Save file** | Career, settings, replay history and matches in progress (the fullest backup) | The phone's share sheet where it takes files, else a download (`profile-save.tsx`) |
| **Transfer code** | Career, campaign runs and settings; replays and saved duels stay behind (the panel says so) | A copyable code, a QR when it fits (2,800 characters or fewer), and a `#save/<code>` link that opens the restore |

**Restoring is safe** (`profile-bundle.ts` `loadBundle`):
- It shows a preview of what would change first.
- The career is **merged** (the larger of each: cards, foils, stamps, Merit), so restoring never loses progress the device already had. Everything else is replaced.
- Writes are staged: if storage fills mid-load, every record is put back and the player is told nothing changed.
- A career from a newer version is refused whole.

**Cloud.** The live site has sign-in (its bundle carries a Supabase URL). A player who isn't signed in sees the card's account strip: "Not on file · Progress lives only in this browser · **Sign in**". A build without cloud settings (a fork, a local build) shows "Saved on this device · This build has no sign-in · keep a save file".

## Gaps

| # | Gap | Who it hits | Size | Suggested fix |
|---|---|---|---|---|
| 1 | **No persistent-storage request.** Nothing calls `navigator.storage.persist()`. Browsers may clear a site's storage: Safari clears script-written storage after 7 days without a visit for a site not added to the Home Screen, and any browser may under storage pressure. | Every player who isn't signed in and has no backup. Their whole career is in `localStorage`. | **High** (silent total loss) | Ask for persistent storage once a career exists, and show the result in "Your saves" ("This browser keeps your save" / "This browser may clear it: keep a save file"). Engine-free and small, but a behaviour change, so it isn't done here. |
| 2 | **No backup reminder** and no "last backed up" date. A player who isn't signed in is never told when their only copy is getting valuable. | The same players | Medium | Record the time of the last save-file download or code copy. Show it in "Your saves", and after a milestone (a level-up, say) with no backup in N days, show one quiet note in the shell's note queue. |
| 3 | **A build without sign-in had a dead end on the card.** Its account strip said "keep a save file" but wasn't a button. Saves was one row above, but the strip itself led nowhere. | Forks and local builds (the live site has sign-in) | Low | **Fixed in this PR:** the strip's action is "Back up ›" and it opens Saves. |
| 4 | The transfer code leaves replays and saved duels behind. | Code users | Low (documented on the card) | None needed: the save file carries them. |
| 5 | A signed-out player on the live site gets one action on the strip, "Sign in"; the backup way is the Saves button beside it. | Players who won't sign in | Low | Optional copy: "Progress lives only in this browser · sign in or keep a save file". Left for the copy owner. |

Gaps 1 and 2 are the real "not losing your save" risks. They need a small behaviour change and a decision on the reminder's wording and timing, so this document reports them instead of fixing them.
