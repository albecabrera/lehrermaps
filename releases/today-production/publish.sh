#!/usr/bin/env bash
# Run from the isolated production frontend repository. No server restart or DB access.
set -euo pipefail
cd "$(dirname "$0")/../client"
expected=${1:?Provide the current production index.html SHA-256}
[[ "$expected" =~ ^[0-9a-f]{64}$ ]] || exit 1
node --test src/lib/__tests__/today*.test.js
node today-check.cjs
npm run build
git diff --exit-code HEAD -- src public index.html package.json vite.config.js
test -z "$(git ls-files --others --exclude-standard -- src public)"
tmp=$(mktemp -d)
trap 'rm -f "$tmp/hosts" "$tmp/files" "$tmp/check"; rmdir "$tmp"' EXIT
ssh-keyscan -T 6 -t ed25519 "${LM_HOST:?}" 2>/dev/null > "$tmp/hosts"
test "$(ssh-keygen -lf "$tmp/hosts" | awk '{print $2}')" = "${LM_FINGERPRINT:?}"
remote=(ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$tmp/hosts" -o ConnectTimeout=8 -o IdentitiesOnly=yes -i "${LM_KEY:?}" "${LM_USER:?}"@"${LM_HOST:?}")
release=$(git rev-parse --short HEAD)-$(date +%s)
stage="lm-release-$release"
cd dist
find assets -maxdepth 1 -type f -print | LC_ALL=C sort > "$tmp/files"
printf 'index.html\n' >> "$tmp/files"
while read -r file; do shasum -a 256 "$file"; done < "$tmp/files" > "$tmp/check"
html=$(shasum -a 256 index.html | awk '{print $1}')
app=$(rg -l 'Nur Fokus' assets/App-*.js |head -1)
test -n "$app"
"${remote[@]}" "set -e; test -f httpdocs/maestro/suite.js; test \"\$(sha256sum httpdocs/index.html | cut -d' ' -f1)\" = '$expected'; mkdir -m 700 '$stage'"
COPYFILE_DISABLE=1 tar --no-xattrs -cf - -T "$tmp/files" | "${remote[@]}" "cd '$stage' && tar xf -"
"${remote[@]}" "cd '$stage' && sha256sum -c --quiet -" < "$tmp/check"
"${remote[@]}" "bash -s -- $stage $expected" <<'REMOTE'
set -eu
cd "$HOME/httpdocs"
dir="$HOME/$1"
test "$(sha256sum index.html |cut -d' ' -f1)" = "$2"
for f in "$dir"/assets/*; do
  dest="assets/${f##*/}"
  if test -e "$dest"; then cmp -s "$f" "$dest"; else install -m 0644 "$f" "$dest"; cmp -s "$f" "$dest"; fi
done
cp -p index.html "$dir/previous.html"
install -m 0644 "$dir/index.html" ".$1.html"
mv -f ".$1.html" index.html
REMOTE
url=https://lehrermaps.albertocabrera.de
verify() {
  curl -fsS --max-time 15 "$url/" | cmp - index.html &&
  curl -fsS --max-time 15 "$url/$app" | cmp - "$app" &&
  curl -fsS --max-time 15 "$url/maestro/suite.js?v=24" -o /dev/null
}
if ! verify; then
  "${remote[@]}" "cd httpdocs && test \"\$(sha256sum index.html | cut -d' ' -f1)\" = '$html' && cp -p ~/$stage/previous.html .$stage.rollback && mv .$stage.rollback index.html"
  echo 'Verification failed; previous index restored.' >&2
  exit 1
fi
echo "Verified: $html. Backup: ~/$stage/previous.html"
