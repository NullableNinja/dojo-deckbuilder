# Screens: Home's goal line when Gold Stars are waiting (Dec 22, 2026)

From the Gold Stars lane's owner-path pass, decided by the lead: Home's goal line showed a far series at 0% ("Gold Star ·
Iron Wall 0/62") while the player had 11 Gold Stars to spend.

## SN-143: a level ready to file outranks the nearest goal

When a fighter on file can file their next Personnel Track level today, the goal line says so:
"11 Gold Stars to spend · File Auntie Parry's level 3". Its bar is full, and it opens the Forge's fighter-upgrade screen
with that fighter picked (#forge/fighter/<id>). That screen (#453) is one phone screen with File level as its action, so
the line is one tap from the filing (lead, Dec 22: not the Personnel File). Otherwise the nearest goal stands as before.

- **"Ready" is the workshop's own rule** (app/forge/workshop.ts): the next level's seal, if it asks for one, and enough
  Gold Stars for that fighter, counting the stars Story Mode earmarked for them. `filingGoal` (app/home/filing-goal.ts)
  reads it and does nothing else.
- **Who is named:** fighters on file (their Personnel records), most played first. A fighter the player has never
  played is not named, even though anyone could file level 1.
- **It never weighs on Home's first paint.** The workshop reads the card data, so the check is its own chunk, loaded
  once Home has painted; the nearest goal holds the line until it arrives. A link to a closed page is never shown.

## SN-144: "What's ahead" starts with the Gold Stars to spend

The sheet's first row is "N Gold Stars to spend". It links to the ready fighter's upgrade screen, else to the Forge,
where stars buy card refinements. The goals follow, nearest first.
