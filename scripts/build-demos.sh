#!/usr/bin/env bash
# Builds every demo in demos/* into site/<name>/ for GitHub Pages.
set -uo pipefail

BASE="/${REPO_NAME}"
mkdir -p site
failed=()

for d in demos/*/; do
  name=$(basename "$d")

  if [ ! -f "$d/package.json" ]; then
    echo "Skipping $name (no package.json)"
    continue
  fi

  echo "::group::Build $name"
  if (cd "$d" && npm ci && npx ng build --base-href "$BASE/$name/"); then
    mkdir -p "site/$name"
    cp -r "$d"/dist/*/browser/. "site/$name/"
  else
    echo "::error::Demo '$name' failed to build and was skipped"
    failed+=("$name")
  fi
  echo "::endgroup::"
done

# Landing page: use landing/index.html if present, otherwise generate one
if [ -f landing/index.html ]; then
  cp landing/index.html site/index.html
else
  {
    echo '<!doctype html><meta charset="utf-8"><title>MATRIX demos</title>'
    echo '<h1>MATRIX demos</h1><ul>'
    for d in site/*/; do
      [ -d "$d" ] && n=$(basename "$d") && echo "<li><a href=\"$n/\">$n</a></li>"
    done
    echo '</ul>'
  } > site/index.html
fi

if [ ${#failed[@]} -gt 0 ]; then
  echo "Skipped demos: ${failed[*]}"
fi
