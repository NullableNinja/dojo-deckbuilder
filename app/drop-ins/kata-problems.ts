// The files dropped in content/additions/kata-problems/ (content/additions/kata-problems/README.md), found at build time. Node reads the
// same folder through scripts/drop-ins/kata-problems.mjs (package.json "imports" #drop-ins/*).
import { dropInFiles } from "./files.ts";

export default dropInFiles(import.meta.glob(["../../content/additions/kata-problems/**/*.json", "!**/*.schema.json"], { eager: true, import: "default" }));
