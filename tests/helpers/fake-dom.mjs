// Just enough of a browser document for react-dom/client to mount, update and unmount a small tree in node:test (the
// repo has no jsdom): elements with attributes, styles and text, a document whose activeElement falls back to <body>
// when the focused node leaves the tree, and a window that is a plain EventTarget counting its listeners. Clicks bubble
// to React's root listener by reporting the clicked element as the event's target.

class FakeNode extends EventTarget {
  constructor(ownerDocument, nodeType, nodeName) {
    super();
    Object.assign(this, { ownerDocument, nodeType, nodeName, childNodes: [], parentNode: null });
  }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes.at(-1) ?? null; }
  get nextSibling() { const siblings = this.parentNode?.childNodes; return siblings ? siblings[siblings.indexOf(this) + 1] ?? null : null; }
  get parentElement() { return this.parentNode?.nodeType === 1 ? this.parentNode : null; }
  get isConnected() { let node = this; while (node.parentNode) node = node.parentNode; return node.nodeType === 9; }
  appendChild(child) { return this.insertBefore(child, null); }
  insertBefore(child, before) {
    child.parentNode?.removeChild(child);
    this.childNodes.splice(before ? this.childNodes.indexOf(before) : this.childNodes.length, 0, child);
    child.parentNode = this;
    return child;
  }
  removeChild(child) { this.childNodes.splice(this.childNodes.indexOf(child), 1); child.parentNode = null; return child; }
  contains(node) { for (; node; node = node.parentNode) if (node === this) return true; return false; }
  get textContent() { return this.nodeType === 3 ? this.nodeValue : this.childNodes.map((child) => child.textContent).join(""); }
  set textContent(text) {
    for (const child of this.childNodes) child.parentNode = null;
    this.childNodes = [];
    if (text) this.appendChild(this.ownerDocument.createTextNode(String(text)));
  }
}

class FakeElement extends FakeNode {
  constructor(ownerDocument, tag) {
    super(ownerDocument, 1, tag.toUpperCase());
    this.tagName = this.nodeName;
    this.namespaceURI = "http://www.w3.org/1999/xhtml";
    this.attributes = {};
    this.style = { setProperty(name, value) { this[name] = value; }, removeProperty(name) { delete this[name]; } };
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  hasAttribute(name) { return name in this.attributes; }
  removeAttribute(name) { delete this.attributes[name]; }
  get tabIndex() { return Number(this.attributes.tabindex ?? (this.tagName === "BUTTON" ? 0 : -1)); }
  set tabIndex(value) { this.attributes.tabindex = String(value); }
  get hidden() { for (let node = this; node?.style; node = node.parentNode) if (node.style.display === "none") return true; return false; }
  focus() { this.ownerDocument.focused = this; }
  /** Every element below this one (depth first) that `test` accepts. */
  findAll(test) { return this.childNodes.flatMap((child) => child.nodeType === 1 ? [...(test(child) ? [child] : []), ...child.findAll(test)] : []); }
  querySelector(selector) {
    const tag = /^[a-z]\w*$/.test(selector) ? selector.toUpperCase() : null;
    const className = selector.startsWith(".") ? selector.slice(1) : null;
    if (!tag && !className) throw new Error(`fake-dom: querySelector("${selector}") is not supported`);
    return this.findAll((node) => tag ? node.tagName === tag : (node.attributes.class ?? "").split(" ").includes(className))[0] ?? null;
  }
  closest(selector) {
    for (let node = this; node?.nodeType === 1; node = node.parentNode) if (matches(node, selector)) return node;
    return null;
  }
  click() {
    const event = new Event("click", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "target", { value: this });
    for (let node = this; node; node = node.parentNode) node.dispatchEvent(event);
  }
}

const matches = (node, selector) => selector.split(",").map((part) => part.trim()).some((part) =>
  part.startsWith(".") ? (node.attributes.class ?? "").split(" ").includes(part.slice(1)) : node.tagName === part.toUpperCase());

class FakeDocument extends FakeNode {
  constructor() {
    super(null, 9, "#document");
    this.documentElement = this.appendChild(new FakeElement(this, "html"));
    this.body = this.documentElement.appendChild(new FakeElement(this, "body"));
    this.focused = null;
  }
  get activeElement() { return this.focused?.isConnected ? this.focused : this.body; }
  createElement(tag) { return new FakeElement(this, tag); }
  createTextNode(text) { const node = new FakeNode(this, 3, "#text"); node.nodeValue = text; return node; }
}

/** A fresh document and window on globalThis; `listeners(type)` counts the window's listeners of that type. */
export function installFakeDom() {
  const document = new FakeDocument();
  const window = new EventTarget();
  const counts = new Map();
  const add = window.addEventListener.bind(window);
  const remove = window.removeEventListener.bind(window);
  window.addEventListener = (type, listener, options) => { counts.set(type, (counts.get(type) ?? 0) + 1); add(type, listener, options); };
  window.removeEventListener = (type, listener, options) => { counts.set(type, (counts.get(type) ?? 0) - 1); remove(type, listener, options); };
  Object.assign(window, { document, HTMLIFrameElement: class {}, event: undefined, location: { pathname: "/", reload() { window.reloads += 1; } }, reloads: 0 });
  globalThis.window = window;
  // Nothing in these trees arrives after its commit, so an observer never has anything to report.
  globalThis.MutationObserver = class { observe() {} disconnect() {} };
  globalThis.document = document;
  return { document, window, listeners: (type) => counts.get(type) ?? 0 };
}
