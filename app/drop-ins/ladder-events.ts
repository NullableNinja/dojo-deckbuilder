// The files dropped in content/additions/ladder-events/ (content/additions/ladder-events/README.md), found at build time. Node reads the
// same folder through scripts/drop-ins/ladder-events.mjs (package.json "imports" #drop-ins/*).
import { dropInFiles } from "./files.ts";

export default dropInFiles(import.meta.glob(["../../content/additions/ladder-events/**/*.json", "!**/*.schema.json"], { eager: true, import: "default" }));
