# bento-3: The Last Free Serving

Retired from Story Mode in the Casebook rebuild (docs/story/rebuild-2026-12.md, decision 430). Kept so the best lines stay mineable. Not loaded by the game.

- Objective: Find the recipe box key, then collect two receipts inside (key)
- Fights: Flaming Monk Dude Broski, Ronin Reroll; elite: Gramma Uppercut; boss: Auntie Parry
- Torn Page, "A Card Outside the Box": A scrap marked RICE is tucked under the recipe box clasp. The only instruction is to feed whoever is in front of you.

## Script

# bento-3.open @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Auntie Parry (left)
LEGACY: 023-chapter-3:preMatch
ACTION: You move the donation jar to a table nobody has to pass. In the dish rack there are more bowls than the staff can carry.
MEMO: To clear the charge, show the Board a dated record of a free meal from before the first bill.

# bento-3.mid @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Auntie Parry (left)
LEGACY: 
Auntie Parry: If the meals were free before the fees started, we need a date on paper. You've fed people for years, Bento. What did you keep?

# bento-3.pre-boss @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Auntie Parry (left)
LEGACY: 
Master Bento Blitz: The dates are in my recipe box. The recipe box is classified.
Auntie Parry: So is my patience, dear. Open it.
ACTION: Bento puts the recipe box on the counter, unopened, and picks up his rice paddle instead.

# bento-3.vs @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Auntie Parry (left)
LEGACY: 
Master Bento Blitz: One friendly round for the record, Parry. When the bell rings, we both serve. Nobody in that queue has to win a thing.

# bento-3.won @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Auntie Parry (left)
LEGACY: 023-chapter-3:victory
ACTION: Bento opens the box toward you. The oldest card has a crease from the apron he wore when the program began.
ACTION: The card is for potato salad. Parry’s name is on the back. The date is a year before the first meal charge.
Master Bento Blitz: That is a plate of food. That is a date. I can live with those being the two things I’m expert at.
ACTION: “Needs nerve,” somebody has written in the margin. Parry covers it with her thumb before she passes the card to you.
NIGHT BOOK: She said I could copy the date and the word FREE. The rest was still the cook’s business.
Master Bento Blitz: Parry, you have the ladle. Broski, low flame. I can make rice while somebody else knows what the soup needs.

# bento-3.lost @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Auntie Parry (left)
LEGACY: 023-chapter-3:defeat
Master Bento Blitz: Take the serving spoon. I will wash the dishes.
Auntie Parry: It's still free. We'll repeat the demonstration until the auditor gets it.


## Events (18)

### The Donation Jar

> DONATIONS BY THE DOOR. IF A BOWL CAN’T GET PAST THE JAR, THE JAR MOVES. _(sticky_note)_
>

- Move it by the door
- Count the take

### Queue Tickets

> The ticket roll starts with a date from before the fee. The terminal is printing that ticket number again. _(receipt)_
>

- Re-number the queue
- Serve first and file the old stub

### Parry's Ladle

> Parry holds out her ladle. “I’ve served with this for years. It hasn’t needed a password yet.” _(cast)_
>

- Let Parry serve
- Serve side by side

### The Fee Notice

> Free meals remain free of charge. There is now a charge for processing the charge of zero. _(memo)_
>

- Pay the charge (1 Receipt)
- Refuse in writing

### The Recipe Box Index

> Entry. The recipe box is locked. Its outside pocket holds the index. The first year is written in pencil. _(night_book)_
>

- Read the index card
- Keep the spare clip

### A Late Delivery

> “It says free delivery if we unload it ourselves.” “Is the pallet free of gravity as well?” _(overheard)_
>

- Unload and sign for it
- Send it back

### The Steam Table

> Keep the steam table clear. Staff may rest on the stool, even when the notices on the wall say otherwise. _(bulletin)_
>

- Clear a rest spot
- Take a seat now

### The Auditor's Clipboard

> The auditor can accept an old receipt. A recollection will need to be demonstrated. _(minutes)_
>

- Show the old receipt
- Argue from memory

### Another Spare Container

> SPARE CONTAINER. FILL IT FOR THE NEXT PERSON. THE LID IS UNDER THIS NOTE. _(sticky_note)_
>

- Fill it
- Set it aside for later

### Rush Hour

> The queue reaches the corridor. Someone from the terminal has come to charge for the space between people. _(narrator_caption)_
>

- Defend the queue in a bout
- Open a second hatch

### Rice Water

> Bento pours the rice water into a cup. “I have a use for this. The basil has also submitted a request.” _(cast)_
>

- Drink it
- Water the basil

### The FREE Stamp

> RATE: ZERO. STAMP: FREE. TO STOP THE STAMP, FIRST PROVE THE RATE HAS CHANGED. _(receipt)_
>

- Stamp every receipt
- Save the ink

### Broski Brings the Heat (replay only)

> “I can keep it warm,” says Broski at the hatch. “Show me where your low setting is and I’ll stay right there.” _(overheard)_
>

- Let Broski take the stove
- Keep the stove on low yourself

### The Old Menu (replay only)

> The first menu is older than the fee. Preserve the pencilled date. The grease stain may remain unfiled. _(memo)_
>

- Frame it as evidence
- Clean it for service

### The Mislaid Tray (replay only)

> Entry. One tray arrived at the wrong hatch. I asked who ordered a dumpling. Six hands. _(night_book)_
>

- Take the spare dumpling
- Return the tray

### A Ladle Duel (replay only)

> Parry raises a ladle. “We can practice for our next bout with the big pot, dear. Or we could find a second pot.” _(cast)_
>

- Practice with the big pot
- Fetch a second pot

### The Closing Count (replay only)

> Each meal needs a record. A second tally agrees with the first more reliably when two people do the counting. _(minutes)_
>

- Verify with a second tally
- File one careful count

### The Last Serving (replay only)

> One bowl left, two people at the hatch. The rice cooker is still warm. _(narrator_caption)_
>

- Split the bowl
- Cook a second serving

