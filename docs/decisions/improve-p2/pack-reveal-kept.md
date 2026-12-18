# Decisions: improvement process, pass 2 (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| IP2-E4 | An interrupted pack reveal waits (P2-03) | Back closes the pack ceremony (it holds one history entry). One serial on this device (`paper-fu-pack-seen-v1`, policy device) records the last pack whose reveal reached its summary; the newest booster in the career's packHistory above it, opened within 12 hours, shows as a "Your last pack" strip whose Reveal them replays the same ceremony from the record. It files nothing, so nothing pays twice; claimed series are read now, so a completion banner is never shown twice. "Recently collected" shows 5 cards. | Claude (L15 improve, pass 2) | Done in improve/p2-pack-reveal-kept |
| IP2-E11 | The pack "seen" record is per player and names its career (review 5.1) | `paper-fu-pack-seen-v1` holds `{ profileId, serial }` and carries `{ player: true }` (policy device), so it moves with the account slot. A career the record does not name has no record here: its packs were opened, and maybe seen, on another device, so none is offered; opening a pack on this device starts the career's record just below that pack, so an interrupted reveal here still waits. Seen never goes backward. Not synced: the second device does not offer the first device's interrupted reveal, which stays offered on the first. Nothing pays; the strip still only replays the record. | Claude (L15 improve, pass 2 fixes) | Done in improve/p2-pack-reveal-kept |
