# Plain-English features

The owner's brief (Dec 17) listed six things that didn't make sense: "Office Memos and where they apply, Memo of the Day pay, showing 12 or 13 modes, weekend Daily Bout and Night Shift, the Rivalry stamp, the Ladder phone pass ('Today's filing', which feels weird)."

For each one below there is one plain sentence on what it is, then the call: **keep**, **simplify**, **merge** or **cut**, leaning simpler. Calls that change nothing on screen say so.

## 1. Office Memos

**What it is:** your own house rules for a friendly match. You pick some table switches, house rules and an optional goal, save them as a "memo", and play Quick Duel or Fight a Friend under them. They never add rules to the game and never pay.

**Call: simplify.**
- **Where it was:** the only way in was a "Create a custom match rule" button inside Today's Memo of the Day box. That box is about the Corporate Ladder, so the button read as if custom rules changed the Ladder. They never did.
- **Where it is now:** the button lives on the Fight a Friend desk (#play/friend, Quick Duel's play-a-friend choice since PR #110), where house rules play: **Write house rules**, or **Change house rules** while one is in use. The builder can still send a memo to a Quick Duel against the computer.
- **The name:** players now see one name, **house rules**. The builder's heading is "Write your house rules" and the Friends card's eyebrow is "House rules for your friendlies". "Office Memos" stays as the code's name (app/play/office-memos).

## 2. Memo of the Day pay

**What it is:** one twist a day that applies to every Corporate Ladder run (for example, a different seat rule). It pays nothing extra.

**Call: keep it unpaid, and simplify how it's shown.**
- **No pay:** every reward goes through one door (`careerStore.fileResult` / `fileIdeaPay`). Paying for the twist would need its own balance study, and economy numbers belong to the economy lanes (the open question is PR #50).
- **On Today:** the box now says what it is. The eyebrow is "Today on the Corporate Ladder", with "every Ladder run today" underneath, and the unrelated custom-rule button is gone (see 1).

## 3. Showing 12 or 13 modes

**What it is:** the number of modes a player picks from. It was 13 (an older plan said 12). Since PR #110 it is **11**: Fight a Friend became Quick Duel's play-a-friend choice and Kata Problems became The Fundamentals' practice shelf, joining the Job Board and the Quarterly Review, which already sat inside Today.

**Call: merge (done in PR #110), and never show a count.**
- The answer is 11.
- No screen shows players a mode count, and none should: the number changes whenever a mode merges or unlocks, and a count adds nothing to the choice in front of you.

## 4. The weekend Daily Bout and Night Shift

**What it is:**
- **Night Shift:** one seeded Story chapter a night.
- **Weekends:** on Saturday and Sunday the Night Shift becomes Today's "Contract of the Day", and the Daily Bout drops below it as "Keep your streak", so a streak never breaks on a weekend.

**Call: keep for now; it merges into the Daily Bout redesign.**
- The Daily Bout lane is rebuilding the Daily Bout as a daily card challenge, and the weekend slot is part of that design. Changing it here would be redone a week later.
- Coordinated through the lead: this lane changes nothing in the Daily Bout or the Night Shift.

## 5. The Rivalry stamp

**What it is:** a cosmetic "Won" stamp on your Field Agent ID card. You get it when the department you picked out-scores the rival department over a two-week season. Your K.O.s count toward it, capped at 5 a day. It pays no Merit.

**Call: keep.**
- It's cheap, optional and purely cosmetic, and the card already says it in plain words: "Department Rivalry won for <your side>".
- One fix landed with the engine calls (PR #91): the K.O. that wins a 1v1 Quick Duel now counts toward the season, where before it was silently skipped.

## 6. The Ladder phone pass and "Today's filing"

**What it is:** two separate things that got mixed up.
- The **Ladder phone pass (LP-1)** was a finished design pass that fitted the Corporate Ladder's run screen to a phone. It's done and there's nothing to see by that name.
- **"Today's filing"** was the label over your Daily Bout result.

**Call: simplify.**
- The label should name the result, not the paperwork: "Today's Daily Bout". The Daily Bout lane owns that screen while it rebuilds it, so the lead passed them the copy note; this PR leaves the string alone.
- The phone pass needs no change; it's complete (decisions 371 and 397).
