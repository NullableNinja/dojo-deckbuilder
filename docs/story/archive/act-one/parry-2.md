# parry-2: The Terminal

Retired from Story Mode in the Casebook rebuild (docs/story/rebuild-2026-12.md, decision 430). Kept so the best lines stay mineable. Not loaded by the game.

- Objective: Find the archive key, then collect two invoices inside (key)
- Fights: Ronin Reroll, Coach Karen; elite: Gramma Uppercut; boss: Master Bento Blitz
- Torn Page, "Purchase Not Found": The terminal slip reads MEAL RECEIVED. PURCHASE NOT FOUND. Someone has underlined SEE STAFF twice.
- World Change wc-invoices-everywhere: WX-19 invoices reach Department desks The cubicle maze is papered with WX-19s. Bento has filed a contract to help the canteen queue get its money back.

## Script

# parry-2.open @ canteen-tray-return-conveyor
CAST: Auntie Parry (right), Master Bento Blitz (left)
LEGACY: 001-chapter-2:preMatch
ACTION: You arrive at the hatch just in time to catch a lunch bill before it lands in the soup.
NIGHT BOOK: The terminal on my desk has the same pink paper. I turned mine toward the wall. It got louder.
NPC-TEMP-AUDITOR: Just reconciling! A dumpling that helps a pupil win qualifies as instruction. I can put the bill on the pupil’s tray.
NPC-TEMP-AUDITOR: The tray is company property. There’s a separate charge if they want to keep it.

# parry-2.mid @ canteen-tray-return-conveyor
CAST: Auntie Parry (right), Master Bento Blitz (left)
LEGACY: 
Master Bento Blitz: Do they come with a certificate? I can put it under a dumpling and see which the trainee eats first.
Auntie Parry: Let the Agent match one of these slips to Steve’s. Follow the number in the bottom corner.

# parry-2.pre-boss @ canteen-tray-return-conveyor
CAST: Auntie Parry (right), Master Bento Blitz (left)
LEGACY: 
MEMO: A witnessed bout can put a disputed record before the Department. Send a paper copy. Do not send the soup.
ACTION: You cross out “paying customers” on the notice and write “everyone in line.” The auditor signs beside your edit.
Auntie Parry: Ready, Bento? They eat before the verdict either way.

# parry-2.vs @ canteen-tray-return-conveyor
CAST: Auntie Parry (right), Master Bento Blitz (left)
LEGACY: 
Master Bento Blitz: One witnessed bout, and everyone eats. The auditor may watch. He may not touch the rice.

# parry-2.won @ canteen-tray-return-conveyor
CAST: Auntie Parry (right), Master Bento Blitz (left)
LEGACY: 001-chapter-2:victory
MEMO: Notice entered. The charge may be any amount the Administrator deems instructional.
ACTION: Beside you, Sensei puts a full mug down without taking a sip.
Sensei Ducktape: Every office has an administrator, Bento. Are there any without a lunch break?
ACTION {cue {"visual":"reveal"}}: You turn the terminal so the auditor can read it. FOLDWELL SHARED SERVICES is stamped into the case.
ACTION: Sensei can see the stamp from where he’s standing. He takes his tea into the hall.
NIGHT BOOK: That stamp is on my pay slip. If the Agent asks, I can show them which part is mine.
Auntie Parry: First we feed the queue. Agent, give me the tray with the training invoices on it.
NIGHT BOOK: Every person in line ate. I kept one slip to compare with my pay statement.

# parry-2.lost @ canteen-tray-return-conveyor
CAST: Auntie Parry (right), Master Bento Blitz (left)
LEGACY: 001-chapter-2:defeat
Auntie Parry: You've beaten me, but those kids are still eating for free.
Master Bento Blitz: Have a dumpling. You don't have to win to qualify. That's rather the point.


## Events (18)

### The Hatch Terminal

> Entry. A student looked at the soup. The new payment terminal beeped. The student looked away first. _(night_book)_
>

- Cover it with a tea towel
- Pay 2 Receipts for someone's lunch

### Paid Instruction

> A lunch that helps a student train will be entered as paid instruction. Please use the same queue. _(memo)_
>

- Join the lunch queue
- File a Demonstration Notice

### Bento's Ladle

> “Leave the ladle, please. I finally got it to serve one dumpling at a time.” _(cast)_
>

- Wash the ladle for Bento
- Borrow it

### The Cheerful Auditor

> “Just reconciling! Sorry, do you take the complimentary biscuit here, or do I record it as a benefit in kind?” _(cast)_
>

- Hand over the biscuit
- Eat the biscuit

### Somebody Jumps the Queue (replay only)

> “The back of the queue is over there.” “I've been told to stand beside the terminal.” _(overheard)_
>

- Walk them to the back
- Let it go

### The Terminal Runs Out of Paper (replay only)

> TERMINAL OUT OF PAPER. MEALS ARE FREE UNTIL SOMEBODY FINDS THE SPARE ROLL. _(sticky_note)_
>

- Eat while meals are free
- Hide the spare roll

### One Dumpling, One Receipt (replay only)

> Entry. Mr. Bento asked for a receipt for one dumpling. I found a form for multiples of two. _(night_book)_
>

- Write the receipt by hand
- Make a one-dumpling form

### A Key in the Soup (replay only)

> One key recovered from the soup of the day. The tag reads RECORDS. No second bowl required. _(minutes)_
>

- Keep the key
- Hand it in

### Complimentary Surcharge

> Complimentary bread roll, 1 Receipt. Fee for the word complimentary, 1 Receipt. _(receipt)_
>

- Pay both charges
- Return the roll

### Tray Return Jam

> “Carry your own tray. The conveyor's stopped.” “I can carry it. Where was the belt taking it?” _(overheard)_
>

- Carry everyone's trays
- Give the conveyor a kick

### Terminal Update

> During tonight's terminal update, meals will be listed as pending. The soup will be served as usual. _(memo)_
>

- Eat while charges are pending
- Unplug it early

### The Specials Board

> “Today's special is lunch. I can tell you tomorrow's special now, if you like.” _(cast)_
>

- Order the special
- Ask what's in it

### The Spare Ladle

> BENTO'S SPARE LADLE. IF BENTO ASKS, YOU SAW ONE LADLE TODAY. _(sticky_note)_
>

- Borrow it anyway
- Put it back

### The Queue Committee

> The queue elected a committee. The committee voted to form a separate queue. _(minutes)_
>

- Chair the committee
- Join the lunch queue

### Gramma Inspects the Soup

> “Too much salt for the amount of soup. Bring another bowl and we'll see if that fixes it.” _(cast)_
>

- Fetch her a second bowl
- Ask Gramma for a lesson

### An Invoice in the Napkins

> Entry. An invoice was folded into the napkin dispenser. Each time I pulled for it, a clean napkin came out. _(night_book)_
>

- File it with the others
- Use it as a napkin

### The Second Terminal (replay only)

> A second terminal has been installed. It will issue the first terminal's bills for the cost of billing. _(bulletin)_
>

- Let the terminals bill each other
- Unplug both

### The Receipt for the Receipt (replay only)

> Receipt printing, 1 Receipt. Please turn this receipt over to see the charge for the reverse side. _(receipt)_
>

- Read overleaf
- Recycle it

