// The build-time card index Story's board reads (vite.config.ts storyData, engine/story/catalog.mjs storyCardIndex).
declare module "virtual:saga-cards" {
  const index: {
    catalog: { starterDeck: string[]; pools: Record<string, string[]> };
    cards: Array<{ catalogId: string; name: string } & Record<string, unknown>>;
  };
  export default index;
}

// The same cards' printed words by catalog ID (engine/story/catalog.mjs storyCardText), imported lazily.
declare module "virtual:saga-card-text" {
  const text: Record<string, { rulesText?: string | null; flavorText?: string | null }>;
  export default text;
}

declare module "virtual:classic-act-headings" {
  const acts: Array<{ id: string; title: string }>;
  export default acts;
}
