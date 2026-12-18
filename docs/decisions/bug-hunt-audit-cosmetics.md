# Decisions: feat/audit-cosmetic-grant (lane L13, builds SR-24: the lead's ruling that supersedes SR-22)

Folded into docs/owner-decisions.md by the lead at the end of the push. SR-22 is in docs/decisions/security-internal-audit.md.

| ID | Decision | Why |
| --- | --- | --- |
| BH-AUD-1 | When an Internal Audit notice is filed, the title or stamp its copy names is granted, once ever, as a look only | SR-24 (the lead, Dec 18). A notice names one cosmetic per rule (the same in every variant); the grant record (app/collection/granted-cosmetics.ts) touches no career, Merit or wallet. |
| BH-AUD-2 | The catalog (content/cosmetics.json) is the one place an audit item's name lives; items carry `"grant": "internal-audit"`, and the notices name only the id | No duplicated names; a test checks every id a notice names is a catalog item granted by the audit. |
| BH-AUD-3 | A granted title appears in the Wardrobe only once held | Like the Founder's items: nobody is shown an item they can earn only by a caught edit. |
| BH-AUD-4 | The first notice that grants an item says where it went ("Filed to your Wardrobe: the title …"); later notices read as before | The player learns what changed once, with no extra screen. |
| BH-AUD-5 | Record `paper-fu-granted-cosmetics-v1` travels with saves and merges by union across devices (new opt-in manifest field `merge: "union"`, honoured by cloud sync) | Newest-copy-wins let one device's grant overwrite another's (the lead's review). |
| BH-AUD-6 | A rule grants a cosmetic only if a named test proves it silent on its honest-play edge cases; today: clock rollback, contract calendar, seed rebind, hiring tally | The lead's rule after the review. Launch paperwork (a friend's postcard link opened below Level 10 is refused as "locked"), overtime and ledger mismatch (not wired) keep their notices and grant nothing; the stamp and its ID-card line are removed until a stamped rule is wired and proven. |
| BH-AUD-7 | Clock rollback compares the clock with the latest day this device's own clock reached (a device-only record), and only two or more calendar days back counts | The career's latest day merges from other devices; drift, travel west and an honest clock fix must stay silent (the lead's review). |
| BH-AUD-8 | The Hiring Round counts a contract toward the day it was signed: the hire receipt id ends with `@<signing day>` (older receipts fall back to their filing day) | A contract signed before midnight took a full-pay place on the next day, so an honest fourth contract tripped the tally rule (the lead's review); the pay cap reads the same count, so it is fixed too. |
| BH-AUD-9 | A grant whose storage write fails is not announced | Blocked storage re-announced the grant on every visit (the lead's review). |

