#!/usr/bin/env bash
# Install a GitHub release build under APP_ROOT and make it current, keeping one previous build.
# Usage: ops/deploy.sh [build-<n>]   (default: the newest build)
#        ops/deploy.sh --rollback
set -euo pipefail
ops="$(cd "$(dirname "$0")" && pwd)"
REPO="${REPO:-NeskireDK/practice-piano}"
source "$ops/.env"
: "${APP_ROOT:?set APP_ROOT in ops/.env}"
mkdir -p "$APP_ROOT/releases"
cd "$APP_ROOT"
work="$(mktemp -d "$APP_ROOT/.work.XXXXXX")"
trap 'rm -rf "$work"' EXIT

point() {
  ln -sfn "$2" "$work/link"
  mv -T "$work/link" "$1"
}

sync_soundfonts() {
  local manifest=$1
  cmp -s "$manifest" soundfonts/soundfonts.json && return
  mkdir "$work/soundfonts"
  jq -r '.[] | [.url, .sha256] | @tsv' "$manifest" | while IFS=$'\t' read -r url sha256; do
    curl -fL --retry 3 -sS -o "$work/pack.tar.gz" "$url"
    echo "$sha256  $work/pack.tar.gz" | sha256sum --check --quiet
    tar -xzf "$work/pack.tar.gz" --no-same-owner -C "$work/soundfonts"
  done
  cp "$manifest" "$work/soundfonts/soundfonts.json"
  rm -rf soundfonts
  mv "$work/soundfonts" soundfonts
}

activate() {
  local release=$1 active
  active="$(readlink current || true)"
  [[ "$active" == "$release" ]] || { [[ -z "$active" ]] || point previous "$active"; point current "$release"; }
}

prune_releases() {
  local release
  for release in releases/*/; do
    release="${release%/}"
    [[ "$release" == "$(readlink current)" || "$release" == "$(readlink previous || true)" ]] || rm -rf "$release"
  done
}

if [[ "${1:-}" == --rollback ]]; then
  target="$(readlink previous)" && [[ "$target" != "$(readlink current)" ]] || { echo "no previous build to roll back to" >&2; exit 1; }
  activate "$target"
else
  tag="${1:-$(gh release list -R "$REPO" --limit 50 --json tagName,createdAt \
    --jq '[.[] | select(.tagName | startswith("build-"))] | max_by(.createdAt).tagName // empty')}"
  [[ "$tag" =~ ^build-[0-9]+$ ]] || { echo "no build release found (got '$tag')" >&2; exit 1; }
  gh release download "$tag" -R "$REPO" -p practice-piano.tar.gz -D "$work"
  commit="$(gh api "repos/$REPO/commits/$tag" --jq .sha)"
  gh attestation verify "$work/practice-piano.tar.gz" -R "$REPO" --source-ref refs/heads/main \
    --source-digest "$commit" --signer-workflow "$REPO/.github/workflows/build.yml" --deny-self-hosted-runners
  mkdir "$work/app"
  tar -xzf "$work/practice-piano.tar.gz" --no-same-owner -C "$work/app"
  sync_soundfonts "$work/app/soundfonts.json"
  ln -s ../../soundfonts "$work/app/soundfonts"
  if [[ ! -d "releases/$tag" ]]; then mv "$work/app" "releases/$tag"; fi
  activate "releases/$tag"
  prune_releases
fi
echo "$(readlink current) is live, built from $(cat current/version.txt)"
