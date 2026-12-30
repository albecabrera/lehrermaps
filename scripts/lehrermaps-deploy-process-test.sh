#!/usr/bin/env bash
# Synthetic processes only. Extract the read-only guard, never execute deployment.
set -euo pipefail
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
source <(sed -n '/^is_expected_backend_pid() {/,/^}/p' "$SCRIPT_DIR/deploy-static.sh")
ROOT_DIR=$(mktemp -d)
NODE_BIN=$(command -v node)
pids=()
cleanup() {
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; done
  rm -rf -- "$ROOT_DIR"
}
trap cleanup EXIT
mkdir "$ROOT_DIR/server" "$ROOT_DIR/other"
printf 'setInterval(() => {}, 1000);\n' > "$ROOT_DIR/server/index.js"
cp "$ROOT_DIR/server/index.js" "$ROOT_DIR/server/other.js"
cp "$ROOT_DIR/server/index.js" "$ROOT_DIR/other/index.js"
launch() {
  local directory=$1
  shift
  (cd "$directory" && exec "$@") &
  launched=$!
  pids+=("$launched")
  # Wait until exec has changed the executable from the launching shell to Node.
  for _ in $(seq 1 100); do
    if [ "$(readlink "/proc/$launched/exe" 2>/dev/null)" = "$(readlink -f "$NODE_BIN")" ]; then return; fi
    sleep .02
  done
  echo 'Synthetic Node process did not start.' >&2
  exit 1
}
launch "$ROOT_DIR/server" "$NODE_BIN" index.js
is_expected_backend_pid "$launched" || { echo 'Absolute Node executable incorrectly rejected.' >&2; exit 1; }
launch "$ROOT_DIR/server" bash -c 'exec -a node "$1" index.js' _ "$NODE_BIN"
is_expected_backend_pid "$launched" || { echo 'Bare Node argv[0] incorrectly rejected.' >&2; exit 1; }
for scenario in 'wrong-directory' 'wrong-script' 'extra-argument' 'relative-executable' 'mismatched-executable'; do
  case "$scenario" in
    wrong-directory) launch "$ROOT_DIR/other" "$NODE_BIN" index.js ;;
    wrong-script) launch "$ROOT_DIR/server" "$NODE_BIN" other.js ;;
    extra-argument) launch "$ROOT_DIR/server" "$NODE_BIN" index.js extra ;;
    mismatched-executable) launch "$ROOT_DIR/server" bash -c 'exec -a /nonexistent/node "$1" index.js' _ "$NODE_BIN" ;;
    relative-executable) launch "$ROOT_DIR/server" bash -c 'exec -a ./node "$1" index.js' _ "$NODE_BIN" ;;
  esac
  if is_expected_backend_pid "$launched"; then echo "Unsafe process accepted: $scenario" >&2; exit 1; fi
done
if [[ "$NODE_BIN" =~ ^/opt/plesk/node/([^/]+)/bin/node$ ]]; then
  plesk_version=${BASH_REMATCH[1]}
  launch "$ROOT_DIR/server" "$NODE_BIN" index.js
  # Model Plesk's temporary-name replacement of a still-running executable.
  # The positive content comparison still reads the actual live Node bytes.
  readlink() {
    if [ "$1" = "/proc/$launched/exe" ]; then
      printf '/opt/plesk/node/%s/bin/sed-test (deleted)\n' "$plesk_version"
    else command readlink "$@"; fi
  }
  is_expected_backend_pid "$launched" || { echo 'Byte-identical replaced Plesk Node incorrectly rejected.' >&2; exit 1; }
  cmp() { return 1; }
  if is_expected_backend_pid "$launched"; then echo 'Mismatching replaced executable incorrectly accepted.' >&2; exit 1; fi
  unset -f cmp readlink
fi
if is_expected_backend_pid not-a-pid; then echo 'Invalid PID accepted.' >&2; exit 1; fi
"$NODE_BIN" --input-type=module -e 'import { DatabaseSync } from "node:sqlite"; if (typeof DatabaseSync !== "function") process.exit(1);'
printf 'PASS: absolute/bare Node accepted; wrong cwd/script, extra arguments and relative executable rejected; SQLite available (%s).\n' "$("$NODE_BIN" --version)"
