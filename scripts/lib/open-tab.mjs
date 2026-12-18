// Opening one tab of a paged route the way a player can (scripts/measure/phone-budget.mjs): the tab itself when it is
// on screen, else the folder select a page shows on phones instead of its tab bar (the Field Manual's "Reference
// folder"). A hidden control is never pressed, and the tab that ends up open must be the one asked for.

/** Which control opens `label`: "tab" or "select"; throws when neither visible control can. */
export function controlFor({ tabVisible, selectOptions }, label) {
  if (tabVisible) return "tab";
  if (selectOptions.includes(label)) return "select";
  throw new Error(`no visible tab or select opens "${label}"`);
}

/** Throws unless the open tab (`openLabel`, null for none) is the one asked for. */
export function confirmOpened(openLabel, label) {
  if (openLabel === label) return;
  throw new Error(openLabel ? `asked for "${label}" but "${openLabel}" is open` : `asked for "${label}" but no tab is open`);
}

const TAB_BAR = ".view-stage .page-tabs-shell:not(.page-tabpanel *) > .page-tabs-bar [role=tab]";

/** Opens the tab at `index` (labelled `label`) on `page` with the control a player would use, and checks it opened. */
export async function openTab(page, index, label) {
  const tab = page.locator(TAB_BAR).nth(index);
  const select = page.locator(".view-stage select").filter({ visible: true }).first();
  const selectOptions = (await select.count()) ? await select.locator("option").allTextContents() : [];
  if (controlFor({ tabVisible: await tab.isVisible(), selectOptions: selectOptions.map((text) => text.trim()) }, label) === "tab") await tab.click();
  else await select.selectOption({ label });
  // Wait for the tab to open; if it never does, confirmOpened below names what is open instead.
  await page.waitForFunction(({ selector, label: wanted }) => [...document.querySelectorAll(selector)].some((element) => element.getAttribute("aria-selected") === "true" && (element.querySelector("b") ?? element).textContent.trim() === wanted), { selector: TAB_BAR, label }, { timeout: 5000 }).then(() => true, () => false);
  confirmOpened(await page.$$eval(TAB_BAR, (tabs) => { const open = tabs.find((element) => element.getAttribute("aria-selected") === "true"); return open ? (open.querySelector("b") ?? open).textContent.trim() : null; }), label);
}
