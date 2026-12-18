# bento-1: Crossed Paths

Retired from Story Mode in the Casebook rebuild (docs/story/rebuild-2026-12.md, decision 430). Kept so the best lines stay mineable. Not loaded by the game.

- Objective: Serve three people before the rush (collect)
- Fights: Flaming Monk Dude Broski, Ronin Reroll; elite: Coach Karen; boss: Auntie Parry
- Torn Page, "Till Roll Stub": One dumpling. Paid in thanks. The terminal has referred the payment method to a supervisor.

## Script

# bento-1.open @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Auntie Parry (left)
LEGACY: 023-chapter-1:preMatch
ACTION: You come back to the hatch with the notice. The person at the front of the line asks whether watching the bout costs extra.
ACTION: Bento waits for the terminal to answer. Its little red light is enjoying itself.
ACTION: The hatch bell and the terminal beep at the same time. Bento takes the bell down.
ACTION: He lowers a lid over the terminal. The next beep is polite enough to ignore.

# bento-1.mid @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Auntie Parry (left)
LEGACY: 
Auntie Parry: The invoices charge Steve for rescues and your queue for lunch. Same office. Same paper.
Auntie Parry: You and I spar, everyone eats, and we file together, sweetheart.
Master Bento Blitz: Your ladle in my pot, Parry? Fine. Winner serves first. Everybody in the queue gets lunch.

# bento-1.pre-boss @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Auntie Parry (left)
LEGACY: 
Auntie Parry: We'll both take a turn at the hatch. Show me where you keep the bowls, sweetheart.
ACTION: Bento shifts his pot half a handspan to the left. Just enough room for a second ladle.

# bento-1.vs @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Auntie Parry (left)
LEGACY: 
Master Bento Blitz: Parry, you may serve. You may not stir or season. You may look at the dumplings if both hands stay where I can see them.

# bento-1.won @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Auntie Parry (left)
LEGACY: 023-chapter-1:victory
Master Bento Blitz: That was a documented meal and a largely avoidable fight. Agent, please record them in that order.
ACTION: Parry turns the handle of the ladle toward him. Bento gives her the next bowl instead.
NPC-TEMP-AUDITOR: Just reconciling. I appear to have enjoyed the biscuit. Should I disclose that?
Master Bento Blitz: Have another one. Then you can disclose your favourite.
NIGHT BOOK: I signed as a witness. The young person at the front of the line came back to tell us the broth was too salty.

# bento-1.lost @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Auntie Parry (left)
LEGACY: 023-chapter-1:defeat
Master Bento Blitz: You won the bout. The hatch stays open. I can be outcooked and still feed the queue.
Auntie Parry: Eat first, dear. We'll argue the case again once you've had lunch.

# bento-1.crossed @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Auntie Parry (left)
LEGACY: 
META stamp: "Crossed Paths"
ACTION: The Agent files the canteen notice. Behind the hatch, you find the other half of the carbon still warm.
ACTION: Bento slides the last plate to a student who has started counting coins in their palm.
Master Bento Blitz: Put those away. I gave you lunch. Agent, ask the terminal what it thinks they bought.
MEMO: Canteen record. One bowl served. Payment record. One instructional unit billed. Same minute.


## Events (18)

### The Lunch Rush

> Forty people, one hatch. The terminal is trying to count servings faster than Bento can ladle. _(cast)_
>

- Serve faster
- Make time for each bowl

### Parry at the Hatch

> Parry sets a casserole dish on the hatch. She brings her invoices with it. Bento recognizes the paper. _(cast)_
>

- Let her serve
- Guard your pot

### A Free Meal, Billable

> Memo from the front office. Free meals qualify as paid combat buffs. A price will be supplied shortly. _(memo)_
>

- Set the price at zero
- Take the menu down

### Counting Dumplings

> Entry. Mr. Bento counted the dumplings three times. Someone ate the difference. _(night_book)_
>

- Eat the evidence
- Write down the latest count

### A Spare Empty Container (replay only)

> SPARE CONTAINER. FOR WHOEVER NEEDS IT. NO RECEIPT. _(sticky_note)_
>

- Fill it for someone
- Keep it

### The Terminal Beeps at Bento (replay only)

> “Did it beep at you?” “It beeps at everyone.” “It beeped louder at you.” _(overheard)_
>

- Beep back
- Unplug it

### The Same Afternoon (replay only)

> Entry. The same afternoon from the other side of the counter. I laid two invoices side by side. Same paper. _(night_book)_
>

- Read Parry's invoices
- Read your own invoice

### A Pay-What-You-Can Jar (replay only)

> Entry. The donation jar is by the door, away from the queue. A bowl can reach the hatch without passing it. _(night_book)_
>

- Donate 2 Receipts
- Take from the jar

### The Ticket Rail

> Order ticket. Table four. One dumpling. Paid: thanks. The terminal cannot find a field for that. _(receipt)_
>

- Accept the thanks
- Bill the terminal instead

### Steam in the Kitchen

> “Can you see the hatch?” “I can’t see my hands.” “Then trust the ladle.” _(overheard)_
>

- Trust the ladle
- Open a window

### Hairnets

> Hairnets belong on the hair. Staff wearing theirs as a mask must file a second form explaining the hairstyle. _(memo)_
>

- Wear it properly
- Wear it as a mask

### Parry Offers to Help

> “I’ve served forty from one casserole table. Give me your second ladle, dear.” _(cast)_
>

- Hand her a ladle
- Hand her the menu

### Seven Pleats

> FOLD SEVEN PLEATS. SIX WILL HOLD. THIS IS A MATTER OF HOUSE STYLE. _(sticky_note)_
>

- Fold seven
- Fold six, quickly

### Second Service

> Motion to rename leftovers ‘second service’. Seconded by everyone who wants seconds. _(minutes)_
>

- Second the motion
- Abstain

### The Stairwell Queue

> The queue reaches the stairwell. A second queue has formed to ask where the first one ends. _(bulletin)_
>

- Open a second hatch
- Carry bowls to the stairwell

### The Delivery Driver

> “Forty portions of rice for Paid Instruction. Is that a person, or should I leave it with a form?” _(cast)_
>

- Sign for it
- Challenge the copied order

### Gramma's Order (replay only)

> “Two of what Parry’s having. And a receipt, please. I keep the useful ones.” _(overheard)_
>

- Serve Gramma
- Ask about her collection

### The Till Roll Ends (replay only)

> Till roll, last line. One dumpling. Paid: thanks. Balance: zero. The machine accepted one of those entries. _(receipt)_
>

- Keep the last slip
- Start a new roll

