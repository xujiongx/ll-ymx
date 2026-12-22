#!/bin/sh
set -e
export PATH="$HOME/.bun/bin:$PATH"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ ! -d node_modules/vite ]; then
  echo "Run: bun install" >&2
  exit 1
fi

bun run build:web
bun --bun vite build --watch &
VITE_PID=$!
trap 'kill $VITE_PID 2>/dev/null' EXIT INT TERM

exec bun --hot src/server.ts