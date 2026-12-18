# bento-4: Three Staff

Retired from Story Mode in the Casebook rebuild (docs/story/rebuild-2026-12.md, decision 430). Kept so the best lines stay mineable. Not loaded by the game.

- Objective: Check in all three staff before closing (collect)
- Fights: Coach Karen, Some guy named Steve; elite: Gramma Uppercut; boss: Coupon Carl, Black Belt in Fine Print
- Torn Page, "The First FREE Receipt": The till printed FREE. Mr. Bento asked for a second copy for the wall. This is the spare.

## Script

# bento-4.open @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Coupon Carl, Black Belt in Fine Print (left)
LEGACY: 
ACTION: You return the kitchen key to the three people whose names are now on the roster. Bento asks which one has the shift after his.

# bento-4.mid @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Coupon Carl, Black Belt in Fine Print (left)
LEGACY: 
ACTION: Parry moves the donation jar away from the queue. At the hatch, the staff hand out bowls without pointing anyone toward it.
ACTION: Bento packs a spare empty container for whoever asks for seconds and draws a furious little smiley face on the lid.

# bento-4.pre-boss @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Coupon Carl, Black Belt in Fine Print (left)
LEGACY: 
Master Bento Blitz: Three people can cook here now. I even shared the rice recipe. If anyone asks, that was an administrative error.
Master Bento Blitz: Free lunch. Paid staff. No auditors in the soup.

# bento-4.vs @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Coupon Carl, Black Belt in Fine Print (left)
LEGACY: 
NIGHT BOOK: Entry. Mr. Carl brought terms to the serving hatch. The staff brought a receipt for every meal. Each one says FREE.
NIGHT BOOK: Mr. Bento framed the first receipt and hung it over the covered terminal. Mr. Carl asked to see the terms. I pointed to the frame.

# bento-4.won @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Coupon Carl, Black Belt in Fine Print (left)
LEGACY: 
NIGHT BOOK: The special now reads NO MEAL DEAL. Beneath it the cook has added PAID SHIFT ENDS AT SIX.
NIGHT BOOK: Pollo ordered the vegetarian dumplings. Mr. Bento turned the serving bell around so the next cook could reach it.
ACTION {id director-after-1}: You keep the first FREE receipt in your case. The hands that served the meal still had to be paid.

# bento-4.lost @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Coupon Carl, Black Belt in Fine Print (left)
LEGACY: 
NIGHT BOOK: Entry. The price notice stayed unsigned. Mr. Bento washed the pots. There was a free serving left for the night desk.


## Events (18)

### The Hiring Sign

> PAID SHIFT. TRAINING PROVIDED. If you can find the ladle without me, please show me where you found it. —B _(sticky_note)_
>

- Hang it where applicants queue
- Post it at the till

### The Fine Print

> Coupon terms. ‘Free’ is defined in clause forty-one. Clause forty-one refers the reader to the front of this coupon. _(receipt)_
>

- Read the small print
- Sign without reading

### An Interview

> The dishwasher at the hatch dries both hands. “I can wash and I can block. Which one’s in the job description?” _(cast)_
>

- Offer the paid shift
- Run a practice bout

### The Staff Room

> The staff room has been returned to kitchen staff. Audit chairs must be collected at the door. This includes the comfortable one. _(memo)_
>

- Set it up for a rest
- Set it up for practice

### Carl's Coupon Book

> Carl opens his coupon book. “This covers one free meal. There is a small charge for applying the free.” _(overheard)_
>

- Tear up the coupon
- Read the coupons

### Three Aprons

> Entry. Three aprons on three hooks. The hooks have names on them. Mr. Bento still counts the aprons. _(night_book)_
>

- Put on an apron
- Wash all three

### Payroll Day

> Wages go on the pay slip. Staff meals are served in bowls. The two records are to be kept separately. _(minutes)_
>

- Pay the shift (3 Receipts)
- Serve the staff meal

### Closing Time

> The sign says CLOSED. A customer at the hatch is reading it from the side that says OPEN. _(narrator_caption)_
>

- Close the hatch
- Serve one more bowl

### A Frame for the Receipt

> Bento has picked a frame for the first free receipt. Please leave a little room at the edges. The amount is zero. _(bulletin)_
>

- Fit the frame over the till
- Make a practice print

### Carl Checks the Soup

> Carl peers into the pot. “If you put a price on the steam, I could offer a discount.” _(cast)_
>

- Take the dispute to the mat
- Show him how the staff run the pot

### The Shift Board

> MONDAY: BENTO. TUESDAY: BENTO. WEDNESDAY: BENTO. Space for other names was requested. Here it is. _(sticky_note)_
>

- Put a second name on the board
- Work Wednesday too

### The Big Pot Wash

> Dishwashing slip. One hour of work. One dumpling from the pot. Only the hour belongs on the pay slip. _(receipt)_
>

- Take the whole wash yourself
- Teach the new hire

### Clause 41 (replay only)

> Clause forty-one has been located. It concerns the napkin under the coupon. Nobody is obliged to buy the napkin. _(memo)_
>

- File the clause
- Fold it into a napkin

### Broski Drops By (replay only)

> “I came to keep things warm,” says Broski. “I can give you a reference from the thermometer.” _(overheard)_
>

- Put Broski on the hob
- Give him a bowl

### An Extra Chair (replay only)

> Entry. Mrs. Parry brought a spare chair. She put it beside the staff table. That tells me where she expects to sit. _(night_book)_
>

- Set another staff place
- Ask Parry to cover the till

### The Last Coupon (replay only)

> Final coupon. Void where kindness is distributed without charge. Expiry at the end of this sentence. _(receipt)_
>

- Void it and clear a curse
- Keep it as a souvenir

### The Staff Meal (replay only)

> Bento sets out the bowls. “Sit down and eat. It’s part of the shift. I had to write that in for myself.” _(cast)_
>

- Eat with the staff
- Serve the staff

### Lights Up (replay only)

> All the kitchen lights are on. From the corridor you can see three sets of hands getting the hatch ready. _(narrator_caption)_
>

- Open early
- Take a breath before opening

