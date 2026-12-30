#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR=$(git rev-parse --show-toplevel)
cd "$ROOT_DIR"

API_BASE_URL=https://lehrermaps.albertocabrera.de/api

if ! command -v curl >/dev/null 2>&1; then
  echo "curl is required for production deployment verification." >&2
  exit 1
fi

NODE_BIN=$(readlink -f -- "$(command -v node || true)" 2>/dev/null || true)
if [ -z "$NODE_BIN" ] || ! "$NODE_BIN" --input-type=module -e '
  import { DatabaseSync } from "node:sqlite";
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 22 || (major === 22 && minor < 5) || typeof DatabaseSync !== "function") process.exit(1);
' >/dev/null 2>&1; then
  echo "Node.js 22.5+ with built-in SQLite is required for backend deployment." >&2
  exit 1
fi

test -f client/dist/index.html
test -f client/dist/manifest.json
test -f client/dist/service-worker.js
test -f client/dist/nutrition/index.html
test -d client/dist/assets
# client/dist inherits a default ACL without public read access, and rsync -a
# would copy that mode to the live site (403 for every visitor). Published
# files must always be readable by the web server.
PUBLIC_MODE=--chmod=Du=rwx,Dgo=rx,Fu=rw,Fgo=r
rsync -a "$PUBLIC_MODE" --delay-updates client/dist/assets/ assets/
mkdir -p nutrition
rsync -a "$PUBLIC_MODE" --delete --delay-updates client/dist/nutrition/ nutrition/
# Publish entrypoints only after their assets. The new worker goes last so its
# install step sees the matching HTML and manifest; older hashed assets remain.
rsync -a "$PUBLIC_MODE" --delay-updates client/dist/manifest.json ./
rsync -a "$PUBLIC_MODE" --delay-updates client/dist/index.html ./
rsync -a "$PUBLIC_MODE" --delay-updates client/dist/service-worker.js ./

# The API checks below cannot notice an unreadable page, so check the public
# entrypoint and every asset it references before touching the backend.
SITE_URL=${API_BASE_URL%/api}
LIVE_HTML=$(mktemp)
trap 'rm -f "$LIVE_HTML"' EXIT
curl --fail --silent --show-error --max-time 15 --output "$LIVE_HTML" "$SITE_URL/"
if ! cmp --silent "$LIVE_HTML" client/dist/index.html; then
  echo "The public page does not match client/dist/index.html." >&2
  exit 1
fi
while IFS= read -r asset; do
  curl --fail --silent --show-error --max-time 15 --output /dev/null "$SITE_URL$asset"
done < <(grep -oE '/assets/[^"]+\.(js|css)' client/dist/index.html | sort -u)

# The production backend is a user-owned Node process (not a systemd unit).
# Only terminate the PID recorded by this project after verifying that it is
# actually the expected server process, then start the current sources anew.
PID_FILE="$ROOT_DIR/.logs/server.pid"
mkdir -p "$ROOT_DIR/.logs"

is_expected_backend_pid() {
  local pid=$1
  [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null || return 1

  local process_cwd process_executable
  local -a process_arguments=()
  process_cwd=$(readlink "/proc/$pid/cwd" 2>/dev/null || true)
  process_executable=$(readlink "/proc/$pid/exe" 2>/dev/null || true)
  [ "$process_cwd" = "$ROOT_DIR/server" ] || return 1
  mapfile -d '' -t process_arguments < "/proc/$pid/cmdline" 2>/dev/null || return 1
  [ "${#process_arguments[@]}" -eq 2 ] && [ "${process_arguments[1]}" = "index.js" ] || return 1
  # Some Plesk updates replace Node through a temporary filename, leaving the
  # live executable named e.g. sedXXXXXX (deleted). Do not trust that name:
  # require the expected absolute Plesk argv, same versioned directory, and
  # byte-for-byte equality with the installed Node before accepting the PID.
  if [[ "${process_arguments[0]}" =~ ^/opt/plesk/node/([^/]+)/bin/node$ ]] &&
    [[ "$process_executable" = "/opt/plesk/node/${BASH_REMATCH[1]}/bin/"*" (deleted)" ]] &&
    cmp --silent -- "/proc/$pid/exe" "${process_arguments[0]}"; then
    return 0
  fi
  case "${process_executable##*/}" in
    node|"node (deleted)") ;;
    *) return 1 ;;
  esac
  if [ "${process_arguments[0]}" = "node" ]; then
    return 0
  fi
  # Absolute argv[0] is accepted only when it resolves to the actual executable.
  if [[ "${process_arguments[0]}" = /* ]] &&
    [ "$(readlink -f -- "${process_arguments[0]}" 2>/dev/null)" = "$process_executable" ]; then
    return 0
  fi

  # Plesk may rotate a running Node binary to <version>.back and unlink it
  # while the process continues using the same executable inode. In that
  # case argv[0] still names the original path, while /proc exposes the
  # rotated path with " (deleted)" appended. Accept only that exact Plesk
  # version-path rotation; cwd and argv checks above still bind the server.
  [[ "${process_arguments[0]}" =~ ^/opt/plesk/node/([^/]+)/bin/node$ ]] &&
    [[ "$process_executable" = "/opt/plesk/node/${BASH_REMATCH[1]}.back/bin/node (deleted)" ]]
}

stop_expected_backend_pid() {
  local pid=$1
  if ! is_expected_backend_pid "$pid"; then
    echo "Refusing to stop unexpected PID $pid." >&2
    exit 1
  fi

  kill -TERM "$pid"
  for _ in $(seq 1 30); do
    kill -0 "$pid" 2>/dev/null || return 0
    sleep 1
  done
  echo "Backend PID $pid did not stop gracefully." >&2
  exit 1
}

if [ -f "$PID_FILE" ]; then
  recorded_pid=$(cat "$PID_FILE")
  if [[ "$recorded_pid" =~ ^[0-9]+$ ]] && kill -0 "$recorded_pid" 2>/dev/null; then
    stop_expected_backend_pid "$recorded_pid"
  fi
fi

# A stale PID file must never make a deploy appear successful while an older
# LehrerMaps server still owns the port. Discover that listener, but only stop
# it after the same cwd and command validation as the recorded PID.
listener_pid=$(ss -ltnp "sport = :3001" 2>/dev/null | sed -nE 's/.*pid=([0-9]+).*/\1/p' | head -n 1)
if [ -n "$listener_pid" ]; then
  stop_expected_backend_pid "$listener_pid"
fi

(
  cd "$ROOT_DIR/server"
  setsid nohup "$NODE_BIN" index.js > "$ROOT_DIR/.logs/server.log" 2>&1 < /dev/null &
  echo $! > "$PID_FILE"
)

for _ in $(seq 1 30); do
  new_pid=$(cat "$PID_FILE")
  if kill -0 "$new_pid" 2>/dev/null && curl --fail --silent --show-error --max-time 2 http://127.0.0.1:3001/api/health >/dev/null; then
    break
  fi
  sleep 1
done
new_pid=$(cat "$PID_FILE")
if ! kill -0 "$new_pid" 2>/dev/null || ! curl --fail --silent --show-error --max-time 15 http://127.0.0.1:3001/api/health >/dev/null; then
  echo "Backend failed to start; see $ROOT_DIR/.logs/server.log." >&2
  exit 1
fi

curl --fail --silent --show-error --max-time 15 "$API_BASE_URL/health" >/dev/null

# Mint a short-lived local JWT with the current credential version. No password
# fallback is retained; authorization travels only through stdin, never argv.
randomizer_status=$("$NODE_BIN" server/scripts/deployment-auth.mjs | curl --silent --show-error --output /dev/null --write-out '%{http_code}' --max-time 15 \
  --config - "$API_BASE_URL/randomizer")
anonymous_status=$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' --max-time 15 "$API_BASE_URL/randomizer")
if [ "$anonymous_status" != "401" ]; then
  echo "Expected anonymous GET /api/randomizer to return 401; received $anonymous_status." >&2
  exit 1
fi

if [ "$randomizer_status" != "200" ]; then
  echo "Expected authenticated GET /api/randomizer to return 200; received $randomizer_status." >&2
  exit 1
fi

echo "LehrerMaps: static deploy, public page, backend restart, and production API checks passed."
