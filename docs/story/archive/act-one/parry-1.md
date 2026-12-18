# parry-1: The Dish

Retired from Story Mode in the Casebook rebuild (docs/story/rebuild-2026-12.md, decision 430). Kept so the best lines stay mineable. Not loaded by the game.

- Objective: Collect three witness statements (collect)
- Fights: Flaming Monk Dude Broski, Ronin Reroll; elite: Coupon Carl, Black Belt in Fine Print; boss: Gramma Uppercut
- Torn Page, "The Dish, Itemized": Ledger copy. One orange casserole dish, returned. One orange lid, on loan. The line for the return date is blank.

## Script

# parry-1.open @ night-desk-orange-dish
CAST: Auntie Parry (right), Gramma Uppercut (left)
LEGACY: 001-chapter-1:preMatch
ACTION {id v03-field-agent; cue {"visual":"impact"}; onstage []}: You put a thumb on the reception bell. Before you can ring it, the printer under an orange casserole dish starts to rattle.
NIGHT BOOK {id v03-act-open}: Night Book, first shift with a Field Agent. I gave them a case sleeve. It was the only one without a coffee ring.
NIGHT BOOK {id b1; onstage ["DDB-CHR-CORE-001"]}: Mrs. Parry arrived to collect the dish Gramma left at my desk. The printer stopped when she picked it up.
NIGHT BOOK {id b2}: Forty-one bills and a note. No lid. I kept the machine out of the inventory until it stopped trying to add itself.
Auntie Parry {id b3; cue {"visual":"reveal"}}: Rescue of one Steve from a falling drill. From a vending machine. From both his shoelaces.
Auntie Parry {id b4}: Every one addressed to him. He’s already doing sums. He’ll skip supper if that’s what it takes to pay.
Auntie Parry {id b5}: I can afford an extra potato. He cannot afford forty-one of these.
ACTION {id b6}: You hold the note flat. “Lid at falling class. Bring the person who keeps catching Steve. G.”
Auntie Parry {id b8}: Well. That could be anyone wearing my apron.
ACTION {id b9; backdrop first-aid-certification-classroom; onstage ["DDB-CHR-CORE-001","DDB-CHR-CORE-014"]}: You carry the dish to falling class. Gramma has marked a square of mat just wide enough for one person.
Gramma Uppercut: Stand in the square, dear. You can feel when somebody’s about to fall without doing anything about it.
Gramma Uppercut: Steve asked to learn the fall. The machine thinks he asked for a rescue. You and I can ask him which.
? Where do you set the witness mark for Parry? {id c1}
  - At the edge. Let Steve try first. {flag arc.parry-stands-back; xp +3}
  - Close by. Ask Steve before stepping in. {flag arc.parry-hovering; focus +1}

# parry-1.mid @ first-aid-certification-classroom
CAST: Auntie Parry (right), Gramma Uppercut (left)
LEGACY: 
Auntie Parry: All right, Agent. Move my mark to where Steve stands. I ought to feel the fall before I tell him how it ends.
Auntie Parry: If I reach for your hand out of habit, keep yours at your sides.
Gramma Uppercut: Chin in, dear. The floor’s very good at its job. It has never asked for my endorsement.

# parry-1.pre-boss @ first-aid-certification-classroom
CAST: Auntie Parry (right), Gramma Uppercut (left)
LEGACY: 
ACTION: You move Gramma’s bag out of the landing square. Orange plastic shows through the knitting.
Auntie Parry: That lid was under your elbow the night you put mustard in my potato salad.

# parry-1.vs @ first-aid-certification-classroom
CAST: Auntie Parry (right), Gramma Uppercut (left)
LEGACY: 
Gramma Uppercut: Give me one clean fall, dear. The Agent can mark where your feet began.
Gramma Uppercut: And ask for a hand when you want it. I will stand right here.

# parry-1.won @ first-aid-certification-classroom
CAST: Auntie Parry (right), Gramma Uppercut (left)
LEGACY: 001-chapter-1:victory
Auntie Parry: I hit the mat. The mat sent no bill. Agent, read me the small print on the first one.
Auntie Parry: Family Wellness Exhibition. Nineteenth. The night a folding chair went through our roof.
Auntie Parry {cue {"visual":"reveal"}}: “Instructional, per Incident Report WX-19, section 4.” That is where they learned to charge Steve.
Auntie Parry: That report was about damage. How does helping somebody onto their feet turn into roof damage?
ACTION {cue {"visual":"quiet"}}: At WX-19, Gramma’s needles stop. The orange lid hangs between her hands.
Gramma Uppercut: It was a teaspoon, dear.
NIGHT BOOK: Class signed off. The mat passed. The lid was surrendered without a receipt.
NIGHT BOOK {id v05-parry-room; when {"allOf":[{"flag":"arc.parry-stands-back"},{"notFlag":"arc.parry-hovering"}]}}: Parry waited at the edge of the chalk. Steve tried the fall twice. On the third, he asked if she would watch his elbow.
NIGHT BOOK {id v05-parry-close; when {"allOf":[{"flag":"arc.parry-hovering"},{"notFlag":"arc.parry-stands-back"}]}}: Parry stood within reach. When Steve went down, she asked from there if he wanted a hand. He did. Then he tried again.
NIGHT BOOK {id v05-parry-undecided; when {"anyOf":[{"allOf":[{"flag":"arc.parry-stands-back"},{"flag":"arc.parry-hovering"}]},{"allOf":[{"notFlag":"arc.parry-stands-back"},{"notFlag":"arc.parry-hovering"}]}]}}: Steve asked for one turn alone. Parry waited for the answer before she took a step.
ACTION {id v05-i-parry-file-wx19}: You hold the first invoice flat with the dish and copy WX-19 onto the empty sleeve. The paper will go wherever you go.

# parry-1.lost @ first-aid-certification-classroom
CAST: Auntie Parry (right), Gramma Uppercut (left)
LEGACY: 001-chapter-1:defeat
Auntie Parry: Oh, you old menace. I thought you were going to catch me.
Gramma Uppercut: You did most of it yourself. Would you like a hand up, dear?


## Events (19)

### Forty-One Invoices

> Entry. Forty-one invoices in the orange dish. Mrs. Parry read all forty-one aloud. The dish was the only one still listening. _(night_book)_
>

- Sort them by date
- Sort them by outrage

### Steve Trips

> Steve's heel catches the edge of the mat. Parry's hand is out before he asks. _(cast)_
>

- Catch him
- Let him take the fall

### The Knitting Bag

> “The lid is in my knitting bag.” “I know, Gramma. I was hoping you might say I could have it.” _(overheard)_
>

- Peek in the knitting bag
- Ask for the lid

### Something in the Oven

> OVEN ON. LEAVE THE DOOR SHUT. STEVE, A QUICK LOOK STILL COUNTS. _(sticky_note)_
>

- Open it anyway
- Guard the oven

### Falling Class Sign-Up (replay only)

> Falling Class, 7 p.m. Twelve names on the sheet. Gramma has pencilled Parry in as a beginner. _(memo)_
>

- Cross out your name
- Leave your name on the sheet

### The Invoice Printer Warms Up

> “Hear that? The printer upstairs has started.” “I heard it start. I'm waiting to hear it stop.” _(overheard)_
>

- Unplug it
- Read the first page

### The Invoice Replies

> For reading the first invoice, please find enclosed a second invoice. _(memo)_
>

- Pay 3 Receipts
- Contest the reading fee

### A Spare Chair (replay only)

> Entry. One spare chair at the edge of the mat. I asked who brought it. Three people thanked me for bringing it. _(night_book)_
>

- Sit for a minute
- Offer the chair to a student

### The Mustard Receipt (replay only)

> Entry. One faded till receipt. The date is gone. The word mustard survived, along with a strand of navy yarn. _(night_book)_
>

- Pin it to the corkboard
- Return it to the shop

### Gramma Pours Tea (replay only)

> “Sit, dear. I'll tell you when the boy actually needs a hand. There's tea in the meantime.” _(cast)_
>

- Drink the tea
- Refuse politely

### A Rumour About the Lid (replay only)

> “I heard that lid isn't even hers.” “Then why does she have a sign-out sheet for it?” _(overheard)_
>

- Follow the rumour
- Ignore it

### The Falling Class Photo (replay only)

> Falling Class group photo. Eleven students are mid-fall. Parry is trying to catch eleven students. _(bulletin)_
>

- Fall for the photo
- Try to catch the whole class

### The Drying Fee

> One tea towel, used to dry the orange dish. Drying fee 2 Receipts. The towel remains damp. _(receipt)_
>

- Pay it
- Fold the towel into a sling

### The Lid Sign-Out Sheet

> GRAMMA SIGNED THE LID OUT. DUE BACK SOON. THE NEXT BOX ASKS FOR A DATE. _(sticky_note)_
>

- Write a date
- Ask a witness about the lid

### Warm-Up Circle

> “Circle up, dear. I count the stretches in my head. If you finish before I do, we all start again.” _(cast)_
>

- Stretch with her
- Count for her

### Minutes on the Missing Lid

> One orange lid reported missing and then found. Same lid. Motion to stop reporting it carried. _(minutes)_
>

- Second the motion
- Challenge the minutes

### Sink Duty

> “Is it Parry's turn at the sink?” “She says yes.” “She said yes yesterday, too.” _(overheard)_
>

- Wash up
- Pass the washing-up to someone else

### Mat Inspection

> Mats will be inspected tonight. Falls on mats awaiting inspection must be repeated after inspection. _(bulletin)_
>

- Inspect the mats yourself
- Hide the worst mat

### The Casserole Deposit

> Deposit refundable on return of the orange dish. Dish still out. Ask Gramma about the lid. _(receipt)_
>

- Claim the deposit
- Wait for the refund

