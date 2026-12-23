#!/usr/bin/env bash
# Chromium (a no-op when the cache brought it) and the system packages Playwright says are missing: from the kept
# .deb files when the cache has them, else from apt, keeping the downloads for the next run (.github/actions/playwright).
set -euo pipefail
DEBS="$HOME/.cache/playwright-debs"

npx --no-install playwright install chromium

# The packages still missing, one per line (none: empty). Only Playwright's two answers count: exit 0 saying "All system
# dependencies are installed", or exit 1 with its "Missing system dependencies" list. Anything else (its apt simulation
# failed, say over a broken package) is a failure here, never read as an empty list.
missing() {
  local out code=0
  out="$(npx --no-install playwright install-deps --dry-run chromium 2>&1)" || code=$?
  if [ "$code" -eq 0 ] && grep -q '^All system dependencies are installed' <<< "$out"; then return 0; fi
  if [ "$code" -eq 1 ] && grep -q '^Missing system dependencies' <<< "$out"; then sed -n 's/^  \(\S\+\)$/\1/p' <<< "$out"; return 0; fi
  printf "Playwright could not check Chromium's system packages:\n%s\n" "$out" >&2
  return 1
}

if need="$(missing)" && [ -n "$need" ] && compgen -G "$DEBS/*.deb" > /dev/null; then
  echo "Installing $(ls "$DEBS"/*.deb | wc -l) kept system packages with dpkg."
  sudo dpkg -i "$DEBS"/*.deb > /dev/null || echo "dpkg could not install the kept packages; apt will."
fi

if ! need="$(missing)" || [ -n "$need" ]; then
  mkdir -p "$DEBS/partial"
  sudo apt-get update
  # A failed check is often a half-installed package: let apt finish or repair it first, then ask again.
  sudo apt-get install -y -f --no-install-recommends -o APT::Keep-Downloaded-Packages=true -o Dir::Cache::Archives="$DEBS"
  need="$(missing)"
  if [ -n "$need" ]; then
    echo "Fetching $(wc -l <<< "$need") system packages from apt."
    # shellcheck disable=SC2086 # one package per word
    sudo apt-get install -y --no-install-recommends -o APT::Keep-Downloaded-Packages=true -o Dir::Cache::Archives="$DEBS" $need
  fi
  sudo rm -rf "$DEBS/partial" "$DEBS/lock"
  sudo chown -R "$(id -u):$(id -g)" "$DEBS"
fi

need="$(missing)"
if [ -n "$need" ]; then printf "Chromium's system packages are still missing:\n%s\n" "$need"; exit 1; fi
echo "Chromium and its system packages are ready."
