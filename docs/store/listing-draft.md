# Store listing copy: DRAFT for the owner

> **DRAFT.** Nothing here is published, submitted or decided. It is copy for Tommy to edit, cut or throw away. The
> listing itself (which stores, the price, the age rating, the privacy policy URL) is the owner's call
> (docs/design/monetisation-readiness-2026-12.md §4 and §5). Every claim below is checked against the game as it is
> on main (Dec 18, 2026); the sources are at the end. If the game changes, the claims change with it.

Character counts are measured, spaces included, against each store's limit.

---

## Google Play

**App name** (limit 30): `Paper-Fu: Dojo Deckbuilder` (26)

**Short description** (limit 80):
`Office martial arts in a deckbuilder. Build a deck, file your K.O., climb ranks.` (80)

**Full description** (limit 4,000):

> Welcome to the Department. Your desk is a dojo, your stapler is a weapon, and every fight is filed in triplicate.
>
> Paper-Fu is a card-battling deckbuilder about office martial arts. Pick one of 41 fighters, from a grandmother
> who parries with snacks to a Crash Test Dummy who considers every hit research, and fight with a deck you build
> as you go: Attacks, Defenses, Techniques, Kata and Equipment, played across High, Mid and Low.
>
> **Learn it in one guided fight.** Orientation Day teaches the whole turn in about two minutes, one tip at a time,
> against the Crash Test Dummy.
>
> **Then pick your way to play:**
> - **Quick Duel**: one fighter against the computer, start to finish.
> - **Story Mode**: follow a fighter's case through the Department, chapter by chapter.
> - **The Corporate Ladder**: seven floors of office trouble, from the Mailroom to the Executive Floor.
> - **The Daily Bout**: one fight a day, the same for everyone.
> - **The Job Board, the Quarterly Review and more**: daily contracts and a weekly boss.
> - **Fight a friend** on the same device.
>
> **Collect, upgrade, show off.**
> - 549 cards across 9 booster series, earned by playing. Open packs at the Pack Counter.
> - 30 Clearance Levels to climb, each with its own unlocks.
> - Give your favourite fighters Gold Stars to file their Personnel Track: ten levels, five ranks from Temp to
>   Partner, and looks to earn.
> - Design your own cards in the Card Forge.
>
> **Made for your phone.** Every screen is built for one thumb first, in light and dark. Watch a bout on Auto when
> you'd rather sit back, and play offline once a mode is on your device.
>
> No ads. Everything in the game is earned by playing.

*(about 1,600 characters; room to add, never needed)*

---

## App Store

**Name** (limit 30): `Paper-Fu: Dojo Deckbuilder` (26)

**Subtitle** (limit 30): `Office martial arts card duels` (30)

**Promotional text** (limit 170):
`Orientation Day starts now: one guided fight with the Crash Test Dummy, then 41 fighters, 549 cards and seven floors of office trouble.` (135)

**Description**: the Google Play full description above works as it is.

**Keywords** (limit 100, comma-separated, no spaces after commas):
`deckbuilder,card battle,martial arts,office,karate,dojo,roguelike,collectible,strategy,turn based` (97)

---

## Words to check before any of this is used

- **"No ads. Everything in the game is earned by playing."** True today. It must change, or go, if the owner adds
  any revenue line (study §3).
- **"play offline once a mode is on your device"**: true for the installable web app (Settings → offline). A store
  build's packaging may change how this works; recheck after packaging.
- **"Fight a friend on the same device"**: friend duels open at Clearance Level 10.
- **"roguelike"** in the keywords describes the Corporate Ladder's runs loosely; drop it if it oversells.
- **Name.** The web app is called "Dojo Deckbuilder" (manifest) and the world "Paper-Fu". Which one leads the store
  name is the owner's call; the draft puts Paper-Fu first.

## Sources (checked Dec 18, 2026)

| Claim | Where it is true |
|---|---|
| 41 fighters | `app/data/card-index.json` (fighters) |
| 549 cards, 9 booster series | `content/editions/second-printing/collectible.json`, `series.json` |
| 30 Clearance Levels | `content/packs.json` `levelTrack.levels` |
| Orientation Day, about two minutes, the Crash Test Dummy | Home's lead card; `app/learn/orientation.ts` |
| Seven floors, Mailroom to Executive Floor | The Corporate Ladder's page |
| Daily Bout the same for everyone | `app/today/daily-bout.ts` (one seed per day) |
| Personnel Track: ten levels, Temp to Partner | `content/fighter-upgrades.json` (GS-13) |
| Card Forge | `#forge` (opens at Clearance Level 7) |
| Light and dark | AGENTS.md: co-equal themes |
| Offline | Settings → offline modes (`app/shell/offline-settings.tsx`) |
| No ads; earned by playing | No ad or payment code in the repository; `content/packs.json`: "nothing costs money" |
