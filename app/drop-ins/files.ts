// The browser side of drop-in discovery (engine/content/drop-ins.mjs): import.meta.glob finds every file in a
// content/additions/<kind>/ folder at build time; this turns the glob's map into the [{ path, data }] list node's twin
// (scripts/drop-ins/read.mjs) gives. Each kind's module lives next to the feature that reads it, so a kind's files load
// with that feature's chunk and never with the Home shell.
import { isDropInData } from "../../engine/content/drop-ins.mjs";

export type DropInFile = { path: string; data: unknown };

/** The glob's { "../../content/additions/x/y.json": data } as sorted { path: "content/additions/x/y.json", data }. */
export const dropInFiles = (glob: Record<string, unknown>): DropInFile[] => Object.keys(glob).sort()
  .filter(isDropInData).map((key) => ({ path: key.replace(/^(\.\.\/)+/, ""), data: glob[key] }));
