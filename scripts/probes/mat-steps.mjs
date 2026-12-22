// The steps from #play to a live Quick Duel mat, shared by the accessibility probe (scripts/probes/a11y-axe.mjs) and
// the term-chip check (scripts/check/term-info-targets.mjs): past the first-match offer, through the face-off and the
// opening scene, onto the mat.

/** The first-match offer ("Take the guided match / Play normally") opens over #play on a fresh visit. */
export async function dismissTourOffer(page) {
  const offer = page.locator("dialog.tour-offer[open] .button.ghost");
  if (await offer.count()) await offer.click();
}

/** Opens a Quick Duel mat from #play and stops at its face-off. */
export async function openFaceOff(page) {
  await dismissTourOffer(page);
  await page.locator(".play-phone-fight:visible, .play-ready__go:visible").first().click({ timeout: 10_000 });
  await page.waitForSelector(".playtest-shell .face-off", { timeout: 30_000 });
  await page.waitForTimeout(800);
}

/** Past the face-off: the opening scene card is up. */
export async function openScene(page) {
  await openFaceOff(page);
  await page.locator(".face-off-go").click({ timeout: 10_000 });
  await page.waitForSelector(".scene-reveal-dismiss", { timeout: 15_000 });
  await page.waitForTimeout(800);
}

/** Past the opening scene: the mat itself (hand, HUD, Market). */
export async function openMat(page) {
  await openScene(page);
  await page.locator(".scene-reveal-dismiss").click({ timeout: 10_000 });
  await page.waitForSelector(".scene-reveal-dismiss", { state: "detached", timeout: 15_000 });
  await page.waitForTimeout(1500);
}
