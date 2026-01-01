#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP_DIR="$ROOT/.tmp"
REDIS_DIR="$TMP_DIR/redis"
MONGO_DIR="$TMP_DIR/mongo"
LOG_DIR="$TMP_DIR/logs"

mkdir -p "$REDIS_DIR" "$MONGO_DIR/db" "$LOG_DIR"

REDIS_PIDFILE="$REDIS_DIR/redis.pid"
MONGO_PIDFILE="$MONGO_DIR/mongod.pid"

STARTED_REDIS=0
STARTED_MONGO=0

cleanup() {
  set +e

  if [[ -f "$LOG_DIR/pids" ]]; then
    while read -r pid; do
      [[ -n "${pid:-}" ]] || continue
      kill "$pid" 2>/dev/null || true
    done < "$LOG_DIR/pids"
    rm -f "$LOG_DIR/pids"
  fi

  if [[ "$STARTED_REDIS" -eq 1 && -f "$REDIS_PIDFILE" ]]; then
    redis-cli -p 6379 shutdown nosave 2>/dev/null || true
    kill "$(cat "$REDIS_PIDFILE" 2>/dev/null)" 2>/dev/null || true
    rm -f "$REDIS_PIDFILE"
  fi

  if [[ "$STARTED_MONGO" -eq 1 && -f "$MONGO_PIDFILE" ]]; then
    kill "$(cat "$MONGO_PIDFILE" 2>/dev/null)" 2>/dev/null || true
    rm -f "$MONGO_PIDFILE"
  fi
}

trap cleanup EXIT

if redis-cli -h 127.0.0.1 -p 6379 ping >/dev/null 2>&1; then
  echo "[stack] redis already running (6379)"
else
  echo "[stack] starting redis (6379)…"
  redis-server \
    --bind 127.0.0.1 \
    --port 6379 \
    --dir "$REDIS_DIR" \
    --save "" \
    --appendonly no \
    --daemonize yes \
    --pidfile "$REDIS_PIDFILE" \
    --logfile "$LOG_DIR/redis.log" >/dev/null
  STARTED_REDIS=1
fi

if mongosh --quiet --host 127.0.0.1 --port 27017 --eval "db.runCommand({ping:1}).ok" >/dev/null 2>&1; then
  echo "[stack] mongod already running (27017)"
else
  echo "[stack] starting mongod (27017)…"
  mongod \
    --bind_ip 127.0.0.1 \
    --port 27017 \
    --dbpath "$MONGO_DIR/db" \
    --pidfilepath "$MONGO_PIDFILE" \
    --logpath "$LOG_DIR/mongod.log" \
    --fork >/dev/null
  STARTED_MONGO=1
fi

echo "[stack] starting node services…"
start_service() {
  local name="$1"
  local cmd="$2"
  bash -lc "$cmd" >"$LOG_DIR/${name}.out.log" 2>"$LOG_DIR/${name}.err.log" &
  echo "$!" >>"$LOG_DIR/pids"
}

start_service "marketDataAPI" "node \"$ROOT/services/marketDataAPI.js\""
start_service "apiServer" "node \"$ROOT/services/apiServer.js\""
start_service "websocketEnhanced" "node \"$ROOT/services/websocketEnhanced.js\""
start_service "pythPriceFeed" "node \"$ROOT/services/pythPriceFeed.js\""
start_service "fawazForexFeed" "node \"$ROOT/services/fawazForexFeed.js\""
start_service "orderbookReader" "node \"$ROOT/services/orderbookReader.js\""
start_service "tradeHistoryReader" "node \"$ROOT/services/tradeHistoryReader.js\""

echo "[stack] waiting for ports…"
node - <<'NODE'
const net = require("net");

const targets = [
  { host: "127.0.0.1", port: 6379, name: "redis" },
  { host: "127.0.0.1", port: 27017, name: "mongo" },
  { host: "127.0.0.1", port: 3003, name: "marketDataAPI" },
  { host: "127.0.0.1", port: 3001, name: "apiServer" },
  { host: "127.0.0.1", port: 3002, name: "websocket" },
];

function waitOne({ host, port, name }, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const attempt = () => {
      const socket = net.connect({ host, port });
      socket.once("connect", () => {
        socket.end();
        resolve();
      });
      socket.once("error", () => {
        socket.destroy();
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`${name} not listening on ${host}:${port}`));
          return;
        }
        setTimeout(attempt, 250);
      });
    };
    attempt();
  });
}

(async () => {
  for (const target of targets) {
    process.stdout.write(`[wait] ${target.name}… `);
    await waitOne(target);
    process.stdout.write("ok\n");
  }
})().catch((err) => {
  console.error("\n[wait] failed:", err.message);
  process.exit(1);
});
NODE

echo "[stack] running smoke tests…"
(cd "$ROOT" && npm -s run test:smoke)

echo "[stack] OK"
