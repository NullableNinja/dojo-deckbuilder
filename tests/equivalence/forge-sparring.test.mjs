// Equivalence digests: Forge sparring. A forged design's sparring report (seeded deals from the card's own rules) on
// both printings. It pays no Merit, so the report itself is the digest.
import "./base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import { blankDesign, cleanDesign, specOf } from "../../app/forge/card-forge.ts";
import { runSparring } from "../../app/forge/forge-sparring.ts";
import { digestRunner, stableHash } from "./harness.mjs";

const DESIGNS = {
  "attack-power-4": { power: 4 },
  "guard-high": { kind: "Defense", zone: "High", power: 3 },
  "attack-low-2": { zone: "Low", power: 2 },
};

const cases = {};
for (const [name, patch] of Object.entries(DESIGNS)) {
  for (const printing of ["first-printing", "second-printing"]) {
    cases[`${name}/${printing}`] = () => {
      const report = runSparring(specOf(cleanDesign({ ...blankDesign(), ...patch }), "EQUIVALENCE"), 3, () => {}, printing);
      return { verdict: report.verdict, band: report.band, buyRate: report.buyRate, plays: report.plays, reportHash: stableHash(report) };
    };
  }
}
digestRunner("forge-sparring", "a forged design's sparring report, three pairs, on both printings", cases);
