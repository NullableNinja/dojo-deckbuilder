// A seeded fleet of devices that share one career (docs/design/wallet-ledger.md section 9, the property test): each step
// files, spends, uploads or merges on one device, chosen by a seeded RNG, so a failing run replays from its seed. The
// economy is passed in, so the same fleet drives today's ledger and the new one; nothing here knows a currency.
import { Rng } from "../../engine/rng.mjs";

/**
 * Run `steps` seeded actions over `devices` copies of `base`.
 * `act`: { file(state, receiptId, day), spend(state, day), merge(local, remote), upload?(state, day) } — each returns a
 * new state. `maxGap`: the most days two devices go without merging (the design's window is 21).
 * Returns every device's final state, the single-device reference (every distinct filing once, on one copy; spends are
 * left out of it because two copies' spends may be the same seeded pack or two different ones) and the log.
 */
export function runFleet({ base, act, seed = 1, devices = 2, steps = 60, maxGap = 7 }) {
  const rng = new Rng(seed);
  let copies = Array.from({ length: devices }, (_, index) => ({ ...base, ledgerSource: `device-${index}` }));
  let reference = { ...base, ledgerSource: "reference" };
  const lastMerge = copies.map(() => 0);
  const log = [];
  const filed = [];
  for (let day = 1, step = 0; step < steps; step += 1) {
    if (rng.next() < 0.3) day += 1;
    const device = Math.floor(rng.next() * devices);
    const overdue = lastMerge.findIndex((at) => day - at >= maxGap);
    const roll = rng.next();
    if (overdue >= 0 || roll < 0.2) {
      const [left, right] = overdue >= 0 ? [overdue, (overdue + 1) % devices] : [device, (device + 1) % devices];
      copies = copies.map((copy, index) => (index === left ? act.merge(copies[left], copies[right]) : copy));
      copies = copies.map((copy, index) => (index === right ? act.merge(copies[right], copies[left]) : copy));
      lastMerge[left] = lastMerge[right] = day;
      log.push({ day, merge: [left, right] });
    } else if (roll < 0.75) {
      // Half the filings reuse an id another device already filed (a shared receipt: today's contract, a Story grant).
      const receiptId = filed.length && rng.next() < 0.5 ? filed[Math.floor(rng.next() * filed.length)] : `receipt-${step}`;
      copies = copies.map((copy, index) => (index === device ? act.file(copy, receiptId, day) : copy));
      if (!filed.includes(receiptId)) { filed.push(receiptId); reference = act.file(reference, receiptId, day); }
      log.push({ day, file: receiptId, device });
    } else if (roll < 0.95 || !act.upload) {
      copies = copies.map((copy, index) => (index === device ? act.spend(copy, day) : copy));
      log.push({ day, spend: device });
    } else {
      copies = copies.map((copy, index) => (index === device ? act.upload(copy, day) : copy));
      log.push({ day, upload: device });
    }
  }
  return { copies, reference, log };
}
