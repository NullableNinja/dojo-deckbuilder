// Fight a Friend on an upright phone (APP-FEEL): one screen. The way tabs head it, the slip scrolls in its body and the
// way's one action is its action row; anywhere else the page is exactly as it was.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const page = read("app/play/friends-page.tsx");
const slots = read("app/play/friends-screen.tsx");
const css = read("app/play/friends-phone.css");

test("the desk is a PfScreen whose head and action rows exist only while it is a screen", () => {
  assert.match(slots, /const screen = usePfScreen\(\);/);
  assert.match(page, /<PfScreen key=\{code \?\? "desk"\} head=\{screen \? <div ref=\{setHead\} className="friend-screen-head" \/> : undefined\} action=\{screen \? <div ref=\{setAction\} className="friend-screen-action" \/> : undefined\}>/);
  assert.match(page, /const \{ screen, slots, setHead, setAction \} = useFriendScreenSlots\(\);/);
  assert.match(slots, /const slots = useMemo\(\(\) => \(screen \? \{ head, action \} : \{ head: null, action: null \}\), \[screen, head, action\]\);/, "off a phone screen nothing is portalled");
  assert.match(slots, /return host \? createPortal\(children, host\) : <>\{children\}<\/>;/);
});

test("each way's one action goes to the action row; the way tabs go to the head", () => {
  assert.match(page, /<FriendSlot to="head"><FriendWays value=\{way\} onChange=\{chooseWay\} \/><\/FriendSlot>/);
  assert.match(page, /<FriendSlot to="action"><button type="button" className="bout-fight" onClick=\{createInvite\}>Write the invite/);
  assert.match(page, /<FriendSlot to="action"><button type="button" className="bout-fight" onClick=\{accept\}>Accept and fight/);
  assert.match(read("app/play/pass-and-play-panel.tsx"), /<FriendSlot to="action"><div className="friend-start-dock"><button type="button" className="bout-fight friend-start" onClick=\{startHotseat\}>Start duel/);
});

test("Open still submits its form from the action row: it names the tab panel's id, which the panel spreads last", () => {
  assert.match(page, /const \[paste, setPaste\] = useState\(""\); \/\/ kept here, so a pasted code survives a switch to another way and back/);
  assert.match(page, /form=\{inScreen \? wayPanel\(true, "open"\)\.id : undefined\}/);
  assert.match(page, /const wayPanel = \(phone: boolean, id: FriendWay\) => \(phone \? \{ role: "tabpanel", id: `friend-way-\$\{id\}`/);
});

test("the desk and each code are their own screen, so each keeps its own scroll (Back to the desk finds its place)", () => {
  assert.match(page, /<PfScreen key=\{code \?\? "desk"\} head=/);
  const check = read("scripts/check/phone-screens.mjs");
  assert.match(check, /checked \+= await checkFriendCodeScroll\(browser, base, failures\);/);
  assert.match(check, /Back from an invite finds the desk at \$\{back\}px, not where it was/);
});

test("Back finds the way tab you left: it is kept in its own history entry", () => {
  assert.match(page, /const WAY_STATE = "entry:friendWay";/);
  assert.match(page, /window\.history\.replaceState\(\{ \.\.\.\(window\.history\.state \?\? \{\}\), \[WAY_STATE\]: way \}, "", window\.location\.href\)/);
  assert.match(page, /useState<FriendWay>\(readWay\)/);
});

test("upright phones only, tokens only, and an empty row (an invite already written) leaves no gap", () => {
  assert.match(css, /@media \(max-width: 760px\) and \(min-height: 501px\)/);
  assert.match(css, /\.pf-screen-action:has\(> \.friend-screen-action:empty\), \.pf-screen-head:has\(> \.friend-screen-head:empty\) \{ display: none; \}/);
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
});

test("shell:check holds every way to it", () => {
  const check = read("scripts/check/phone-screens.mjs");
  assert.match(check, /\{ hash: "#play\/friend", action: true \},/, "measured, and its action row must be there");
  assert.match(check, /checked \+= await checkFriendWays\(browser, base, failures\);/);
  assert.match(check, /Open in the action row does not submit the paste form/);
});
