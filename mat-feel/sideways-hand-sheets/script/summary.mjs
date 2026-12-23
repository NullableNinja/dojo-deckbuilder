// Reads a capture's measurements.json and prints, per state and size (light), what the decision note quotes:
// the hand's card width and smallest tap area, where Hand list sits, the menu's two ways out and the card detail's foot.
// node summary.mjs <measurements.json>
import { readFileSync } from "node:fs";
const all = JSON.parse(readFileSync(process.argv[2], "utf8"));
const at = (b) => (b ? `${b.x},${b.y}–${b.y + b.h}` : "—");
for (const [name, m] of Object.entries(all)) {
  if (!name.endsWith("-light")) continue;
  const cards = m.cards.filter((card) => card.tap > 0);
  const smallest = cards.length ? Math.min(...cards.map((card) => card.tap)) : null;
  const parts = [name.replace("-light", ""), `card ${m.cardWidth}`];
  if (smallest !== null) parts.push(`min tap ${smallest}px²`);
  if (name.startsWith("menu")) parts.push(`back ${at(m.menu.back)}`, `leave ${at(m.menu.leave)}`);
  if (name.startsWith("read")) parts.push(`prev ${at(m.detail.previous)}`, `next ${at(m.detail.next)}`, `close ${at(m.detail.close)}`);
  if (name.startsWith("choice") && m.sheet) parts.push(`sheet ${m.sheet.x},${m.sheet.y} ${m.sheet.w}x${m.sheet.h}, scroll ${m.sheet.scrollHeight}/${m.sheet.clientHeight}, below fold: ${m.sheet.belowFold.join(", ") || "none"}`);
  parts.push(`names ${m.names.map((n) => `${n.text}:${n.lines}${n.cut ? " cut" : ""}`).join(", ")}`);
  console.log(parts.join(" | "));
}
