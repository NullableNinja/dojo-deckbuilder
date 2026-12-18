// The contrast of each status layer's darkest opaque stroke (from its computed colours) against the tier fill it sits on.
import { readFileSync } from "node:fs";
const rows = JSON.parse(readFileSync(process.argv[2], "utf8"));
const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const parse = (v) => [...(v ?? "").matchAll(/rgba?\(([^)]+)\)/g)].map(([, s]) => s.split(",").map(Number));
const table = {};
for (const row of rows) {
  if (row.size !== "tablet") continue;
  const candidates = [...parse(row.image), ...(parseFloat(row.borderWidth) > 0 ? parse(row.border) : []), ...parse(row.shadow)].filter((c) => c.length === 3 || c[3] === 1);
  const fill = parse(row.fill)[0];
  const best = candidates.length ? Math.max(...candidates.map((c) => ratio(c, fill))) : 0;
  const key = `${row.status} ${row.theme} ${row.motion ? "motion" : "reduced"}`;
  (table[key] ??= {})[row.tier] = best.toFixed(2);
}
for (const [key, tiers] of Object.entries(table)) console.log(`${key.padEnd(28)} ${tiers.healthy} ${tiers.warning} ${tiers.critical}`);
