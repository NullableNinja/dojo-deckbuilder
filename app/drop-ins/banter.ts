// The files dropped in content/additions/banter/ (content/additions/banter/README.md), found at build time. Node reads the
// same folder through scripts/drop-ins/banter.mjs (package.json "imports" #drop-ins/*).
import { dropInFiles } from "./files.ts";

export default dropInFiles(import.meta.glob(["../../content/additions/banter/**/*.json", "!**/*.schema.json"], { eager: true, import: "default" }));
