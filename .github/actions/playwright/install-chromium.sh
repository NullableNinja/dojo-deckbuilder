#!/usr/bin/env bash
# Chromium (a no-op when the cache brought it) and the system packages Playwright says are missing: from the kept
# .deb files when the cache has them, else from apt, keeping the downloads for the next run (.github/actions/playwright).
set -euo pipefail
DEBS="$HOME/.cache/playwright-debs"

npx --no-install playwright install chromium

# The packages still missing, one per line; the dry run exits 1 when there are any.
missing() { npx --no-install playwright install-deps --dry-run chromium | sed -n 's/^  \(\S\+\)$/\1/p' || true; }

if [ -n "$(missing)" ] && compgen -G "$DEBS/*.deb" > /dev/null; then
  echo "Installing $(ls "$DEBS"/*.deb | wc -l) kept system packages with dpkg."
  sudo dpkg -i "$DEBS"/*.deb > /dev/null || echo "dpkg could not install the kept packages; apt will."
fi

left="$(missing)"
if [ -n "$left" ]; then
  echo "Fetching $(echo "$left" | wc -l) system packages from apt."
  mkdir -p "$DEBS/partial"
  sudo apt-get update
  # shellcheck disable=SC2086 # one package per word
  sudo apt-get install -y --no-install-recommends -o APT::Keep-Downloaded-Packages=true -o Dir::Cache::Archives="$DEBS" $left
  sudo rm -rf "$DEBS/partial" "$DEBS/lock"
  sudo chown -R "$(id -u):$(id -g)" "$DEBS"
fi

if [ -n "$(missing)" ]; then echo "Chromium's system packages are still missing:"; missing; exit 1; fi
echo "Chromium and its system packages are ready."
