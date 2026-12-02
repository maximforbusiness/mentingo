#!/usr/bin/env bash

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TOOLS_DIR="${MENTINGO_TOOLS_DIR:-$HOME/.local/opt/mentingo}"
DATA_DIR="${MENTINGO_DATA_DIR:-$HOME/.local/share/mentingo}"
NODE_BIN_DIR="${MENTINGO_NODE_BIN_DIR:-$HOME/.nvm/versions/node/v24.22.3/bin}"
RUN_DIR="$DATA_DIR/run"
LOG_DIR="$DATA_DIR/logs"
POSTGRES_DIR="$TOOLS_DIR/usr/lib/postgresql/16/bin"

mkdir -p "$RUN_DIR" "$LOG_DIR" "$DATA_DIR/redis" "$DATA_DIR/rustfs"

export PATH="$NODE_BIN_DIR:$PATH"
export LD_LIBRARY_PATH="$TOOLS_DIR/usr/lib/x86_64-linux-gnu:$TOOLS_DIR/usr/lib/postgresql/16/lib${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"

is_running() {
  local service_name="$1"
  local expected_command="${2:-}"
  local pid_file="$RUN_DIR/$service_name.pid"
  local service_pid
  local process_state
  local command_line

  [[ -f "$pid_file" ]] || return 1
  service_pid="$(cat "$pid_file")"
  [[ "$service_pid" =~ ^[0-9]+$ ]] || return 1
  kill -0 "$service_pid" 2>/dev/null || return 1
  process_state="$(ps -p "$service_pid" -o stat= 2>/dev/null || true)"
  [[ "$process_state" != Z* ]] || return 1

  if [[ -n "$expected_command" ]]; then
    command_line="$(tr '\0' ' ' < "/proc/$service_pid/cmdline" 2>/dev/null || true)"
    [[ "$command_line" == *"$expected_command"* ]] || return 1
  fi
}

ensure_port_free() {
  local port="$1"
  local service_name="$2"

  if lsof -nP -iTCP:"$port" -sTCP:LISTEN; then
    echo "Cannot start $service_name: port $port is busy" >&2
    return 1
  fi
}

start_background() {
  local service_name="$1"
  local port="$2"
  local expected_command="$3"
  shift 3

  if is_running "$service_name" "$expected_command"; then
    echo "$service_name is already running"
    return
  fi

  rm -f "$RUN_DIR/$service_name.pid"
  ensure_port_free "$port" "$service_name"
  nohup "$@" > "$LOG_DIR/$service_name.log" 2>&1 &
  echo $! > "$RUN_DIR/$service_name.pid"
  echo "Started $service_name (PID $(cat "$RUN_DIR/$service_name.pid"))"
}

terminate_tree() {
  local parent_pid="$1"
  local child_pid

  for child_pid in $(pgrep -P "$parent_pid" 2>/dev/null || true); do
    terminate_tree "$child_pid"
  done
  kill -TERM "$parent_pid" 2>/dev/null || true
}

wait_for_port_release() {
  local port="$1"

  for attempt in $(seq 1 40); do
    if ! lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
      return 0
    fi
    sleep 0.25
  done
  return 1
}

stop_process() {
  local service_name="$1"
  local expected_command="$2"
  local port="$3"
  local service_pid

  if ! is_running "$service_name" "$expected_command"; then
    rm -f "$RUN_DIR/$service_name.pid"
    echo "$service_name is not running"
    if ! wait_for_port_release "$port"; then
      echo "Port $port is still held by another process:" >&2
      lsof -nP -iTCP:"$port" -sTCP:LISTEN >&2 || true
      return 1
    fi
    return 0
  fi

  service_pid="$(cat "$RUN_DIR/$service_name.pid")"
  terminate_tree "$service_pid"
  for attempt in $(seq 1 20); do
    if ! kill -0 "$service_pid" 2>/dev/null; then
      break
    fi
    sleep 0.25
  done
  rm -f "$RUN_DIR/$service_name.pid"

  # A supervisor left from an earlier session can keep the listener alive after its wrapper dies.
  if ! wait_for_port_release "$port"; then
    echo "Stopped $service_name, but port $port is still held by:" >&2
    lsof -nP -iTCP:"$port" -sTCP:LISTEN >&2 || true
    return 1
  fi
  echo "Stopped $service_name"
}

start_postgres() {
  if is_running postgres postgres; then
    echo "postgres is already running"
    return
  fi

  [[ -s "$DATA_DIR/postgres/PG_VERSION" ]] || {
    echo "PostgreSQL data directory is not initialized: $DATA_DIR/postgres" >&2
    return 1
  }
  ensure_port_free 41432 postgres
  "$POSTGRES_DIR/pg_ctl" -D "$DATA_DIR/postgres" -l "$LOG_DIR/postgres.log" \
    -o "-p 41432 -k $RUN_DIR" start
  head -n 1 "$DATA_DIR/postgres/postmaster.pid" > "$RUN_DIR/postgres.pid"

  for attempt in $(seq 1 30); do
    if "$POSTGRES_DIR/pg_isready" -h 127.0.0.1 -p 41432 -U postgres >/dev/null 2>&1; then
      return
    fi
    sleep 1
  done
  echo "PostgreSQL did not become ready" >&2
  return 1
}

start_redis() {
  if is_running redis redis-server; then
    echo "redis is already running"
    return
  fi

  rm -f "$RUN_DIR/redis.pid"
  ensure_port_free 41679 redis
  "$TOOLS_DIR/usr/bin/redis-server" --bind 127.0.0.1 --port 41679 \
    --daemonize yes --dir "$DATA_DIR/redis" --dbfilename dump.rdb \
    --logfile "$LOG_DIR/redis.log" --pidfile "$RUN_DIR/redis.pid"
  "$TOOLS_DIR/usr/bin/redis-cli" -h 127.0.0.1 -p 41679 ping >/dev/null
  echo "Started redis"
}

start_services() {
  start_postgres
  start_redis
  if ! is_running mailhog mailhog; then
    ensure_port_free 41825 mailhog-ui
  fi
  if ! is_running rustfs rustfs; then
    ensure_port_free 41901 rustfs-console
  fi
  start_background mailhog 41025 mailhog \
    "$TOOLS_DIR/bin/mailhog" \
    -smtp-bind-addr 127.0.0.1:41025 \
    -api-bind-addr 127.0.0.1:41825 \
    -ui-bind-addr 127.0.0.1:41825
  start_background rustfs 41900 rustfs \
    env RUSTFS_ACCESS_KEY=rustfsadmin RUSTFS_SECRET_KEY=rustfsadmin \
    "$TOOLS_DIR/bin/rustfs" server \
    --address 127.0.0.1:41900 \
    --console-enable --console-address 127.0.0.1:41901 \
    "$DATA_DIR/rustfs"
  start_background caddy 41080 caddy \
    "$TOOLS_DIR/bin/caddy" run --config "$DATA_DIR/Caddyfile" --adapter caddyfile
  start_background api 41300 "--filter=api" \
    pnpm --dir "$REPO_ROOT" --filter=api dev
  start_background web 41733 "vite dev" \
    pnpm --dir "$REPO_ROOT" --filter=web exec vite dev \
    --host 127.0.0.1 --port 41733 --strictPort

  echo "Services are starting; API compilation can take a few minutes."
  echo "Run scripts/bl-home-dev.sh status to inspect them."
}

stop_services() {
  local failures=0
  stop_process web "vite dev" 41733 || failures=$((failures + 1))
  stop_process api "--filter=api" 41300 || failures=$((failures + 1))
  stop_process caddy caddy 41080 || failures=$((failures + 1))
  stop_process mailhog mailhog 41025 || failures=$((failures + 1))
  stop_process rustfs rustfs 41900 || failures=$((failures + 1))
  stop_process redis redis-server 41679 || failures=$((failures + 1))
  if [[ -s "$DATA_DIR/postgres/PG_VERSION" ]]; then
    "$POSTGRES_DIR/pg_ctl" -D "$DATA_DIR/postgres" -m fast stop || true
    rm -f "$RUN_DIR/postgres.pid"
  fi

  if [[ "$failures" -gt 0 ]]; then
    echo "Some ports are still in use; review the listeners above before starting again." >&2
    return 1
  fi
}

show_status() {
  local service_name
  local port
  local service_pid

  for service_name in postgres redis mailhog rustfs caddy api web; do
    if is_running "$service_name"; then
      service_pid="$(cat "$RUN_DIR/$service_name.pid")"
      printf '%-10s running (PID %s)\n' "$service_name" "$service_pid"
    else
      printf '%-10s stopped\n' "$service_name"
    fi
  done

  echo
  for port in 41432 41679 41025 41825 41900 41901 41080 41300 41733; do
    if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
      printf 'port %-6s listening\n' "$port"
    else
      printf 'port %-6s closed\n' "$port"
    fi
  done

  echo
  if curl -fsS --max-time 5 -H 'Host: max-bl-home--41080.getbb.app' \
    http://127.0.0.1:41080/api/healthcheck; then
    echo
  else
    echo "API healthcheck is not ready" >&2
  fi
}

case "${1:-}" in
  start)
    start_services
    ;;
  stop)
    stop_services
    ;;
  restart)
    stop_services
    start_services
    ;;
  status)
    show_status
    ;;
  *)
    echo "Usage: $0 {start|stop|restart|status}" >&2
    exit 2
    ;;
esac
