#!/usr/bin/env bash
ROOT="$(cd "$(dirname "$0")" && pwd)"
if [ -f "$ROOT/.dev.pids" ]; then
  PIDS=$(cat "$ROOT/.dev.pids")
  echo "Stopping dev $PIDS"
  kill $PIDS 2>/dev/null || true
  rm -f "$ROOT/.dev.pids" "$ROOT/.backend.pid" "$ROOT/.frontend.pid"
fi
if [ -f "$ROOT/.backend.pid" ]; then
  kill $(cat "$ROOT/.backend.pid") 2>/dev/null || true
  rm -f "$ROOT/.backend.pid"
fi
if [ -f "$ROOT/.frontend.pid" ]; then
  kill $(cat "$ROOT/.frontend.pid") 2>/dev/null || true
  rm -f "$ROOT/.frontend.pid"
fi
pkill -f "uvicorn app.main:app.*8001" 2>/dev/null || true
pkill -f "uvicorn app.main:app.*8000" 2>/dev/null || true
pkill -f "next-server.*3001" 2>/dev/null || true
pkill -f "next dev" 2>/dev/null || true
# don't kill docker's containers unless explicitly requested
echo "Stopped dev. (docker: docker compose down  or  sudo docker compose down)"
