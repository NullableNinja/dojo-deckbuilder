// Node twin for content/additions/errata/ (package.json "imports" #drop-ins/*): read by the build steps that apply them.
import { readDropIns } from "./read.mjs";

export default readDropIns("errata");
