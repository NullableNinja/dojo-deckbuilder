// The files dropped in content/additions/voice-lines/ (content/additions/voice-lines/README.md), found at build time. Node reads the
// same folder through scripts/drop-ins/voice-lines.mjs (package.json "imports" #drop-ins/*).
import { dropInFiles } from "./files.ts";

export default dropInFiles(import.meta.glob(["../../content/additions/voice-lines/**/*.json", "!**/*.schema.json"], { eager: true, import: "default" }));
