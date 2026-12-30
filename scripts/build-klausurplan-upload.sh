#!/usr/bin/env bash
# Rebuild the published design with isolated upload, document-action and QuickAccess overlays.
set -euo pipefail
if [[ $# -ne 0 ]]; then
  echo 'Usage: bash scripts/build-klausurplan-upload.sh' >&2
  exit 2
fi
root=$(git rev-parse --show-toplevel)
work=$(mktemp -d -t lehrermaps-upload-build-XXXXXX)
echo "Isolated build directory: $work"
git -C "$root" archive fe3d9abffe02e8acbb5a89cf427f5bb8958616a3 client | tar -x -C "$work"
ln -s "$root/client/node_modules" "$work/client/node_modules"
(cd "$work" && git apply "$root/client/overlays/klausurplan-upload.patch" && git apply "$root/client/overlays/klausurplan-document-actions.patch" && git apply "$root/client/overlays/quick-access-organization.patch")
# Reuse the safe preview without replacing the published frontend or its dependencies.
mkdir -p "$work/client/src/styles"
cp "$root/client/src/components/KlausurplanDocumentPreview.jsx" "$work/client/src/components/"
cp "$root/client/src/lib/klausurplanPreview.js" "$work/client/src/lib/"
cp "$root/client/src/styles/klausurplanPreview.css" "$work/client/src/styles/"
(cd "$work/client" && npm run build)
echo "Candidate static files: $work/client/dist"
echo 'No publication, database access, or watcher changes performed.'
