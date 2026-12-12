// The files dropped in content/additions/job-board/ (content/additions/job-board/README.md), found at build time. Node reads the
// same folder through scripts/drop-ins/job-board.mjs (package.json "imports" #drop-ins/*).
import { dropInFiles } from "./files.ts";

export default dropInFiles(import.meta.glob(["../../content/additions/job-board/**/*.json", "!**/*.schema.json"], { eager: true, import: "default" }));
