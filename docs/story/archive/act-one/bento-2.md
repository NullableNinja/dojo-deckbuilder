# bento-2: The Cool Lunch

Retired from Story Mode in the Casebook rebuild (docs/story/rebuild-2026-12.md, decision 430). Kept so the best lines stay mineable. Not loaded by the game.

- Objective: Take three temperature readings (collect)
- Fights: Ronin Reroll, Coach Karen; elite: Some guy named Steve; boss: Flaming Monk Dude Broski
- Torn Page, "A Sponsor’s Envelope": The sponsor envelope is still sealed. One corner is singed. Broski has written ARRIVED LIKE THIS beside it.

## Script

# bento-2.open @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Flaming Monk Dude Broski (left)
LEGACY: 023-chapter-2:preMatch
ACTION: An official is coming to witness a hot meal. You hold your hand over the stove and feel exactly room temperature.
MEMO: The kitchen has supervision. It needs one small, trustworthy flame.

# bento-2.mid @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Flaming Monk Dude Broski (left)
LEGACY: 
Flaming Monk Dude Broski: Dude, you need a hot meal for the demonstration. I can heat one pot without calling the fire brigade. I've practiced.

# bento-2.pre-boss @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Flaming Monk Dude Broski (left)
LEGACY: 
ACTION: Before Broski's heat test, Bento takes down three paper decorations. Then he sees a fourth flutter over the stove.
Master Bento Blitz: Show me the controlled setting. The dumplings stay in the kitchen until I have seen it with my own eyes.

# bento-2.vs @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Flaming Monk Dude Broski (left)
LEGACY: 
Flaming Monk Dude Broski: Low and steady for the dumplings. A sponsor sent me an envelope, too. I'll open it after the test. It smells like a brochure.

# bento-2.won @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Flaming Monk Dude Broski (left)
LEGACY: 023-chapter-2:victory
Master Bento Blitz: Still got my eyebrows. Agent, you can sign the heat check.
ACTION {cue {"visual":"reveal"}}: Broski slides his sponsor’s flyer off the warm counter. “Twentieth Family Wellness Retreat. Disposable participants welcome.”
Flaming Monk Dude Broski: I thought that meant they’d bring cups, dude. I liked that they put my name at the top.
Master Bento Blitz: There was never a twentieth. I helped clear the nineteenth with Parry. We were still sweeping when the letters came.
Master Bento Blitz: You eat before you answer this. Agent, put it where we can all read it.

# bento-2.lost @ canteen-tray-return-conveyor
CAST: Master Bento Blitz (right), Flaming Monk Dude Broski (left)
LEGACY: 023-chapter-2:defeat
Master Bento Blitz: Turn the flame down. You don't need to impress the rice.
Flaming Monk Dude Broski: Okay. Too much heat. I'll cool it down and we'll try again.


## Events (18)

### The Hob Dial

> HOB DIAL. SERVICE MARK: LOW. SETTING NINE IS FOR THE TEST POT. Ask Broski where the test pot went. _(sticky_note)_
>

- Turn it to low
- Test setting nine

### The Cool Box

> The cool box can go through the side passage. It has wheels. It does not have brakes. _(memo)_
>

- Wheel it through the passage
- Pack it with ice

### A Singed Apron

> Broski at the sink. “The mark was there when I got it.” The apron was still warm. _(overheard)_
>

- Wear it anyway
- Bin it and cut a card

### The Tasting Spoon

> Bento holds out a spoon. “Tell me what temperature it is. ‘Chef was right’ is not a temperature.” _(cast)_
>

- Taste it now
- Let it cool first

### The Heat Log

> Eleven readings entered. The same handwriting signed all eleven, including the one signed ‘independent witness’. _(minutes)_
>

- Take a fresh reading
- Add a twelfth signature

### A Sample on the Envelope

> Sponsor delivery. One sealed envelope, one free sample clipped outside. Sample terms: +2 HP for your next opponent. _(receipt)_
>

- Take the sample card
- Return it sealed

### The Extinguisher Drill

> Extinguisher drill at noon. Keep the pot on at your own risk. The drill is why we have a pot. _(bulletin)_
>

- Run the drill
- Cook through the drill

### A Steam Hat

> Entry. I found a chef’s hat over the steamer. It had risen to twice the height of the chef. Noted. _(night_book)_
>

- Wear the hat
- Wring it out

### A Practice Bout

> Broski points to the mat. “I can spot a warm-up. The key word there is warm.” _(cast)_
>

- Take a practice bout
- Ask him to spot the next bout

### Cold Rice

> The rice cooker has been unplugged since breakfast. Bento weighs a repeat against a fresh start. _(narrator_caption)_
>

- Repeat the recipe
- Start with fresh rice

### The Cooling Pack

> COOLING PACK: TOP SHELF. STEP STOOL: ALSO TOP SHELF. Whoever filed this has very long arms. _(sticky_note)_
>

- Fetch the cooling pack
- Grab the spare ice pack

### A Hot Take

> “How hot?” “I stopped measuring when the spoon stood up.” Broski calls that a successful test. _(overheard)_
>

- Back Broski’s test
- Reset to the service mark

### The Second Hob (replay only)

> The second hob is available for bookings. Staff wanting to practice may book the gap between two people who disagree on the time. _(memo)_
>

- Claim a practice slot
- Wait for your turn

### The Lost Oven Mitt (replay only)

> Lost Property docket. One left oven mitt filed. The right mitt is inside it. The form has space for only one. _(receipt)_
>

- Claim the pair
- Leave them for the owner

### The Test Plate (replay only)

> Record the serving temperature. A plate that silences the taster is not a reliable reading. _(minutes)_
>

- Serve it piping hot
- Log a warm test plate

### The Thermometer (replay only)

> The kitchen thermometer reads ‘YES’. This is acceptable on the booking form. It is less useful in soup. _(bulletin)_
>

- Replace it (2 Receipts)
- Trust the reading and move on

### Lights Out (replay only)

> Entry. The fuse went. Broski held a steady glow over the stove. I could read the fuse-box label from my desk. _(night_book)_
>

- Cook by the glow
- Find the fuse box

### The Final Temperature Check (replay only)

> The bowls are lined up. Bento can take one more reading or get the first plate through the hatch. _(narrator_caption)_
>

- Log a final reading
- Plate up now

