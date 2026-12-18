# Decisions: feat/audit-cosmetic-grant (lane L13, builds SR-24: the lead's ruling that supersedes SR-22)

Folded into docs/owner-decisions.md by the lead at the end of the push. SR-22 is in docs/decisions/security-internal-audit.md.

| ID | Decision | Why |
| --- | --- | --- |
| BH-AUD-1 | When an Internal Audit notice is filed, the title or stamp its copy names is granted, once ever, as a look only | SR-24 (the lead, Dec 18). A notice names one cosmetic per rule (the same in every variant); the grant record (app/collection/granted-cosmetics.ts) touches no career, Merit or wallet. |
| BH-AUD-2 | The catalog (content/cosmetics.json) is the one place an audit item's name lives; items carry `"grant": "internal-audit"`, and the notices name only the id | No duplicated names; a test checks every id a notice names is a catalog item granted by the audit. |
| BH-AUD-3 | A granted title appears in the Wardrobe only once held; a granted stamp shows on the ID card | Like the Founder's items: nobody is shown an item they can earn only by a caught edit. |
| BH-AUD-4 | The first notice that grants an item says where it went ("Filed to your Wardrobe: the title …"); later notices read as before | The player learns what changed once, with no extra screen. |
| BH-AUD-5 | Record `paper-fu-granted-cosmetics-v1` travels with saves (policy "progress") | Cosmetics already travel the same way; a look earned once should not vanish on a new device. |
