// The crash report's payload (docs/decisions/crash/crash-reports.md): what one client error sends, and nothing more.
// Every field is trimmed, bucketed or scrubbed here so a report can never carry the player's e-mail, account id, save
// data or full address. The database checks the same shapes again (supabase/migrations/*_client_errors.sql).

export type CrashSource = "error" | "rejection" | "render";
export type CrashPayload = {
  source: CrashSource;
  message: string;
  stack: string;
  route: string;
  build: string;
  browser: string;
  viewport: string;
  theme: string;
  install_id: string;
};
/** What the page knows when an error lands, read by the caller (app/platform/crash-reporter.ts). */
export type CrashContext = { hash: string; build: string; userAgent: string; width: number; height: number; theme: string | undefined; installId: string };

export const MESSAGE_MAX_CHARS = 500;
export const STACK_MAX_BYTES = 2048;
const BUILD_PATTERN = /^[A-Za-z0-9._-]{1,40}$/;
const INSTALL_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Order matters: addresses lose their query and fragment (a #save/ link carries a whole save) before anything else runs.
const SCRUBBERS: ReadonlyArray<[RegExp, string | ((match: string) => string)]> = [
  [/\b[a-z][a-z0-9+.-]*:\/\/[^\s)'"]+/gi, (address) => fileOf(address)],
  [/[^\s@<>()'"]+@[^\s@<>()'"]+\.[a-z]{2,}/gi, "<email>"],
  [/\beyJ[A-Za-z0-9_-]{8,}(\.[A-Za-z0-9_-]+){0,2}/g, "<token>"],
  [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<id>"],
  [/\b[A-Za-z0-9_-]{32,}\b/g, "<token>"],
  [/\d{7,}/g, "<number>"],
];

/** An address as the file it names, with its line and column: `index-ab12.js:1:2345`. Origin, query and fragment go. */
function fileOf(address: string) {
  const position = /(:\d+){1,2}$/.exec(address)?.[0] ?? "";
  const bare = address.slice(0, address.length - position.length).split(/[?#]/)[0];
  const file = bare.split("/").filter(Boolean).pop() ?? "";
  return /:\/\/?$/.test(bare) || !file.includes(".") ? `<url>${position}` : `${file}${position}`;
}

/** Text with every address, e-mail, token, id and long number replaced by a placeholder. */
export function scrubbed(text: string) {
  return SCRUBBERS.reduce((current, [pattern, replacement]) => current.replace(pattern, replacement as string), text);
}

const encoder = new TextEncoder();
/** At most `limit` bytes of UTF-8, never cutting a character in half. */
export function trimmedToBytes(text: string, limit: number) {
  if (encoder.encode(text).length <= limit) return text;
  let kept = "";
  let bytes = 0;
  for (const character of text) {
    const size = encoder.encode(character).length;
    if (bytes + size > limit) break;
    kept += character;
    bytes += size;
  }
  return kept;
}

/** The route name only (`#ladder`, `#card`): anything after it can name a card, a friend code or a whole save. */
export function routeOf(hash: string) {
  const name = /^#?([a-z0-9-]{1,32})/i.exec(hash)?.[1];
  return name ? `#${name.toLowerCase()}` : "#home";
}

/** The browser family and platform, `chrome-android` or `safari-ios`: never the version or device model. */
export function browserFamilyOf(userAgent: string) {
  const family = /SamsungBrowser/i.test(userAgent) ? "samsung"
    : /Edg(e|A|iOS)?\//i.test(userAgent) ? "edge"
      : /Firefox|FxiOS/i.test(userAgent) ? "firefox"
        : /Chrome|CriOS|Chromium/i.test(userAgent) ? "chrome"
          : /Safari/i.test(userAgent) ? "safari" : "other";
  const platform = /Android/i.test(userAgent) ? "android"
    : /iPhone|iPad|iPod/i.test(userAgent) ? "ios"
      : /Windows/i.test(userAgent) ? "windows"
        : /Macintosh|Mac OS X/i.test(userAgent) ? "mac"
          : /Linux|CrOS/i.test(userAgent) ? "linux" : "other";
  return `${family}-${platform}`;
}

export const VIEWPORT_BUCKETS = ["w360", "w414", "w600", "w900", "w1280", "wide"] as const;
const BUCKET_WIDTHS = [360, 414, 600, 900, 1280];
/** The window's width bucket and orientation, `w414-portrait`: never its exact size. */
export function viewportBucketOf(width: number, height: number) {
  const index = BUCKET_WIDTHS.findIndex((limit) => width <= limit);
  const bucket = VIEWPORT_BUCKETS[index === -1 ? VIEWPORT_BUCKETS.length - 1 : index];
  return `${bucket}-${width > height ? "landscape" : "portrait"}`;
}

/** The report for one error, every field trimmed and scrubbed; null when there is nothing worth sending. */
export function crashPayloadOf(source: CrashSource, error: unknown, context: CrashContext): CrashPayload | null {
  const { message, stack } = describe(error);
  const cleanMessage = Array.from(scrubbed(message).trim()).slice(0, MESSAGE_MAX_CHARS).join("");
  // "Script error." with no stack is a cross-origin script (an extension): nothing here to fix.
  if (!cleanMessage || (/^Script error\.?$/i.test(cleanMessage) && !stack)) return null;
  return {
    source,
    message: cleanMessage,
    stack: trimmedToBytes(scrubbed(stack), STACK_MAX_BYTES),
    route: routeOf(context.hash),
    build: BUILD_PATTERN.test(context.build) ? context.build : "unbuilt",
    browser: browserFamilyOf(context.userAgent),
    viewport: viewportBucketOf(context.width, context.height),
    theme: context.theme === "light" || context.theme === "dark" ? context.theme : "unknown",
    install_id: INSTALL_ID_PATTERN.test(context.installId) ? context.installId : "00000000-0000-4000-8000-000000000000",
  };
}

function describe(error: unknown): { message: string; stack: string } {
  if (error instanceof Error) return { message: `${error.name}: ${error.message}`, stack: typeof error.stack === "string" ? error.stack : "" };
  if (typeof error === "string") return { message: error, stack: "" };
  return { message: `Non-error thrown: ${Object.prototype.toString.call(error)}`, stack: "" };
}
