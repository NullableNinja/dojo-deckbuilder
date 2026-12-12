// Node's stand-in for Vite's `virtual:saga-cards` (vite.config.ts sagaCards): the same index from the same game data,
// for tests that load the app's Story screens (tests/helpers/tsx-hook-loader.mjs resolves the specifier here).
import { storyCardIndex } from "../../engine/story/catalog.mjs";
import { loadSecondPrintingData } from "../../scripts/lib/story-package-fs.mjs";

export default storyCardIndex(loadSecondPrintingData());
