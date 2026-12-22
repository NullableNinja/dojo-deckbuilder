# Mobile lane: the mat HUD's 12px floor and hand discovery (mobile re-score of main 43e3567d)

Stacked on #385 (mat-clunky PR 1). The re-score's #1 pain on the mat: 16–20 items under 12px every turn, and names cut off.

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-110 | One rule at the end of phone-mat.css lifts the mat's own words to 12px: the bar's Menu and Log, the strips' Kit and Stats, the scene line, the lane words, the incoming strike's line and icon, the hand row (Hand list, the tip, Deck and Discard), the dock's owner line and the status badge. | They were 10–11px. One rule keeps the floor in one place, and costs little against the mat's CSS record. |
| Mobile-111 | On a phone the strip's status is a one-word badge ("Tempo ready" → "Tempo"). It never shrinks: the seat line gives way first. The whole status is its `title`, in the strip's and the portrait's accessible names, and in Stats one tap away. | "Tempo re…", "No Weapon…": a cut word says nothing. Screens' #379 adds tap-to-explain in Stats. |
| Mobile-112 | The edge strips of the cards behind are 18px before the spotlight's 0.7 scale (12.6px as drawn, from 9.1). They run nearly the card's whole height, so a name still reads ("BREATHING D…") beside its ▲/✕ mark. | The re-score: 9–10px vertical names. |
| Mobile-113 | The swipe tip is one line, "Swipe to browse", in the hand's top row right of Hand list. It still shows only until the first touch, and while it does, the upright card keeps clear of it too (the left reserve grows by 108px). Deck and Discard draw above the cards. | The tip sat under Hand list, over the fan, in two wrapped lines; the upright card hid "Deck". |
| Mobile-114 | The stand gate (`scripts/check/mat-stand.mjs`) also fails on any of the mat's own words under 12px in Yell (a card's printed face and the stickers on it are the faces' own type), and on a chip under the tip. | Keeps the floor from creeping back. |
