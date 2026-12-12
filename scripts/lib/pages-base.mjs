// The site's path on GitHub Pages: the repository's name, from GITHUB_REPOSITORY (set by GitHub Actions), so a fork or a
// renamed repository builds for its own path. Locally (no GITHUB_REPOSITORY) it is the game's own repository name.
export const DEFAULT_REPOSITORY = "dojo-deckbuilder";

/** "/<repository>/" for GITHUB_REPOSITORY "owner/repository"; the default repository's path when it is unset. */
export function pagesBase(githubRepository = process.env.GITHUB_REPOSITORY) {
  const name = githubRepository?.split("/").at(-1)?.trim();
  return `/${name || DEFAULT_REPOSITORY}/`;
}
