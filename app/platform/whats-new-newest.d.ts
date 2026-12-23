// The newest What's new entry's key, made at build time from content/whats-new.json (vite.config.ts whatsNewNewest).
declare module "virtual:whats-new-newest" {
  const newest: string | null;
  export default newest;
}
