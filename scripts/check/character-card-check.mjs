// Measures every character card in the dev harness (character-cards-dev.html): no visible text under 10 px, no text
// overflowing its card, every stat with its word, in both themes. Run with `npm run dev` going:
//   node scripts/check/character-card-check.mjs [base-url]   (default http://localhost:5173/dojo-deckbuilder/)
// Writes a summary and exits 1 on any failure.
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");

const base = process.argv[2] ?? "http://localhost:5173/dojo-deckbuilder/";
const browser = await chromium.launch();
let failures = 0;
for (const theme of ["light", "dark"]) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${base}character-cards-dev.html?theme=${theme}&stamps=Story%20loan`, { waitUntil: "networkidle" });
  await page.waitForSelector("[data-check] .pf-face");
  const report = await page.evaluate(() => {
    const problems = [];
    let cards = 0;
    for (const holder of document.querySelectorAll("[data-check]")) {
      cards += 1;
      const face = holder.querySelector(".pf-face");
      const box = face.getBoundingClientRect();
      const walker = document.createTreeWalker(face, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim()) continue;
        const element = node.parentElement;
        const style = getComputedStyle(element);
        if (element.closest("[hidden]") || element.getClientRects().length === 0 || style.visibility === "hidden") continue;
        let hidden = false;
        for (let at = element; at && at !== face; at = at.parentElement) if (getComputedStyle(at).display === "none") hidden = true;
        if (hidden) continue;
        const size = parseFloat(style.fontSize);
        if (size < 10) problems.push(`${holder.dataset.check}: "${node.textContent.trim().slice(0, 30)}" at ${size}px`);
        // Text a clamp inside the card hides on purpose (a 2-line tagline) is clipped away first; whatever is still
        // there must sit inside the card's paper, so text the card's own edge cuts off is a failure.
        const clips = [];
        for (let at = element; at && !at.classList.contains("cf-paper") && at !== face; at = at.parentElement) {
          if (getComputedStyle(at).overflow !== "visible") clips.push(at.getBoundingClientRect());
        }
        const paper = (face.querySelector(".cf-paper") ?? face).getBoundingClientRect();
        const range = document.createRange(); range.selectNodeContents(node);
        for (const raw of range.getClientRects()) {
          let rect = { left: raw.left, right: raw.right, top: raw.top, bottom: raw.bottom };
          for (const clip of clips) rect = { left: Math.max(rect.left, clip.left), right: Math.min(rect.right, clip.right), top: Math.max(rect.top, clip.top), bottom: Math.min(rect.bottom, clip.bottom) };
          if (rect.right - rect.left < 1 || rect.bottom - rect.top < 1) continue;
          if (rect.left < paper.left - 1 || rect.right > paper.right + 1 || rect.top < paper.top - 1 || rect.bottom > paper.bottom + 1) {
            problems.push(`${holder.dataset.check}: "${node.textContent.trim().slice(0, 30)}" spills out of the card`);
            break;
          }
        }
      }
      // No text may run under the badge, its word tab or the lanyard slot (text inside them is theirs).
      const marks = [...face.querySelectorAll(".cf-badge, .cf-word, .cf-slot")].map((mark) => [mark, mark.getBoundingClientRect()]);
      for (const text of face.querySelectorAll(".cf-name, .cf-series, .cf-tagline, .cf-stats > div, .cf-stamps b, .cf-summary")) {
        if (getComputedStyle(text).display === "none") continue;
        const own = text.getBoundingClientRect();
        for (const [mark, at] of marks) {
          if (mark.contains(text)) continue;
          const overlapX = Math.min(own.right, at.right) - Math.max(own.left, at.left);
          const overlapY = Math.min(own.bottom, at.bottom) - Math.max(own.top, at.top);
          if (overlapX > 1 && overlapY > 1) problems.push(`${holder.dataset.check}: "${text.textContent.trim().slice(0, 24)}" runs under .${mark.className.split(" ")[0]}`);
        }
      }
      // Each stat cell's word must fit its cell (no word cut by the cell).
      for (const cell of face.querySelectorAll(".cf-stats dt, .cf-word")) {
        if (cell.scrollWidth > cell.clientWidth + 1) problems.push(`${holder.dataset.check}: stat word "${cell.textContent}" is cut`);
      }
      const name = face.querySelector(".cf-name");
      if (name && name.getBoundingClientRect().height < 10) problems.push(`${holder.dataset.check}: name not shown`);
    }
    return { cards, problems };
  });
  console.log(`${theme}: ${report.cards} cards, ${report.problems.length} problems`);
  for (const problem of report.problems.slice(0, 40)) console.log(`  ${problem}`);
  failures += report.problems.length;
  await page.close();
}
await browser.close();
process.exit(failures ? 1 : 0);
