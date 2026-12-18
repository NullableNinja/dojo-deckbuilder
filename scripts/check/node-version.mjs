// Refuses to run the project's checks on a Node release with the JSON.parse
// memory-corruption flaw (Node 26.0.0 through 26.15.0). The project is pinned
// to Node 24 LTS (.nvmrc, CI); Node 26.15.1 and later are also accepted.
const [major, minor, patch] = process.versions.node.split(".").map(Number);

function isAffected() {
  if (major !== 26) return false;
  return minor < 15 || (minor === 15 && patch < 1);
}

if (isAffected()) {
  console.error(
    `Node ${process.versions.node} has the JSON.parse memory-corruption flaw (26.0.0 to 26.15.0). ` +
      "Use Node 24 LTS (see .nvmrc) or Node 26.15.1 or later.",
  );
  process.exit(1);
}
console.log(`Node ${process.versions.node}: not an affected release.`);
