# Decision: the Personnel Track rebuilt to the owner's design (PR A: levels 1 to 5)

The owner rejected the live track on Dec 18, 2026: "1 HP does NOTHING for the game … instead you went with almost
pointless upgrades." The track had been shrunk to fit a +12.5-point cap (GS-3, GS-10). That cap is revoked. The owner
then ruled out skins ("every skin is 30+ new sprites … I don't have the money to BUILD the skins"), and set the size:
"I don't want them OP, but it should change the curve a bit and make it more fun."

| ID | Decision | Why |
| --- | --- | --- |
| GS-18 | GS-3 and GS-10 are superseded. Every playing level is felt (about +2 to +8 win-rate points against the same Certified computer), level 5 lands near 75%, and the full track tops out at 85% or less (hard ceiling 87%) once PR B rebuilds levels 6 to 10. | The owner's quotes above. Measured on 600 paired seeds, the owner's literal plan (+5 HP, then a flat +1 ATK, DEF or Speed) ran 58% after level 1, 85% after level 2 and 99% at the top: OP. The lead chose option X: keep every shape and dose it, so each level is felt and the top is not a foregone conclusion. |
| GS-19 | Level 1 is +5 max HP. Level 2 is a Specialty pick, changeable between matches, in an opening form: +1 Attack Power on the first Attack, or +1 Guard on the first Defense, of each of the first two turns, or +1 Speed for the first two rounds. | +5 HP is the owner's explicit ask. A flat printed stat measured +20 to +34 points on its own (GS-1), so the pick keeps its three flavours but only for the opening. |
| GS-20 | Level 3, the Signature Move: the fighter's first Belt promotion readies +2 Attack Power on their next Attack. When that Attack lands the mat shows "SIGNATURE MOVE!", the fighter strikes their signature-attack pose and a stapler flourish plays; the fight log says so twice (ready, landed). | Tied to the Belts, as the owner's design asks. It lands in nearly every match. The engine emits one generic `perk-landed` event when a bonus with `announce` is spent, so no screen knows a fighter. |
| GS-21 | Level 4, Second Wind (it replaces the Field Uniform): once a match, the first time a hit leaves the fighter at a third of their HP or less, they heal 3. Level 5, Mastery (it replaces the Legend File's art): +1 Focus at the start of each of their first two turns, plus the title Legend, stamped on their Personnel File beside the rank. | No skins (owner). Second Wind listens to a new generic moment, `afterDamage`; Mastery uses a new generic action, `gainFocus`. Looks are token-drawn only: titles, stamps and nameplates. |
| GS-22 | Saves: a level bought under its old id is read under its new one (`fighterTrack.renamed`: field-uniform → second-wind, legend-file → mastery, dress-uniform → gold-nameplate), so old level N stays new level N. No refunds. | The lead's call: keep it simple. |
| GS-23 | Levels 6 to 10 stay as they were for now, without skins: Conditioning II (+5 HP), a Brass Nameplate, the Signature Finisher (+3, once), a Gold Nameplate (it replaces the Dress Uniform) and the Black Folder stamp. The interim top of about 86.7% (with level 6's +5 HP and level 8's +3) is deliberate, and lasts only until PR B, which replaces levels 6 to 10 and must bring the top back to 85% or less. | One PR per half, as the lead allowed. |

## For ChatGPT (art/canon)

AR-ART-6 (Personnel Track looks) is withdrawn: the owner ruled out skins, and every look is now token-drawn. The lead
updates docs/for-chatgpt/ACTIVE-REQUESTS.md.
