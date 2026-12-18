// The build-time card index Story's board reads (vite.config.ts storyData, engine/story/catalog.mjs storyCardIndex).
declare module "virtual:saga-cards" {
  const index: {
    catalog: { starterDeck: string[]; pools: Record<string, string[]> };
    cards: Array<{ catalogId: string; name: string } & Record<string, unknown>>;
  };
  export default index;
}

declare module "virtual:classic-act-headings" {
  const acts: Array<{ id: string; title: string }>;
  export default acts;
}
