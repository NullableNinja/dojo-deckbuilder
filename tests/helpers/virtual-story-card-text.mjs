// Node's stand-in for Vite's `virtual:saga-card-text` (vite.config.ts storyData): the Story cards' printed words, from
// the same game data (tests/helpers/tsx-hook-loader.mjs resolves the specifier here).
import { storyCardText } from "../../engine/story/catalog.mjs";
import { loadSecondPrintingData } from "../../scripts/lib/story-package-fs.mjs";

export default storyCardText(loadSecondPrintingData());
