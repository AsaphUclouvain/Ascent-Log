#!/usr/bin/env bash
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
DB_URL="sqlite:///$ROOT/dev.db"

echo "== Ascent Log — local dev (no Docker) =="
echo "DB: $DB_URL"
echo ""

# --- Node version ---
if [ -f "$HOME/.nvm/nvm.sh" ]; then
  source "$HOME/.nvm/nvm.sh"
  nvm use 20 >/dev/null 2>&1 || nvm install 20 >/dev/null 2>&1 && nvm use 20
  echo "Node $(node --version)  npm $(npm --version)"
else
  echo "nvm not found — using system node $(node --version)"
fi

# --- Backend ---
echo ""
echo "--- Backend setup ---"
if [ ! -d "$BACKEND/.venv" ]; then
  python3 -m venv "$BACKEND/.venv"
fi
source "$BACKEND/.venv/bin/activate"
pip install -q -r "$BACKEND/requirements.txt"

# Ensure schema is at head via explicit migration (no runtime ALTER at startup)
echo "Ensuring DB schema via Alembic..."
(cd "$ROOT" && DATABASE_URL="$DB_URL" "$BACKEND/.venv/bin/alembic" -c backend/alembic.ini upgrade head) || echo "Alembic upgrade skipped (DB may be fresh — will be created via seed)"

# seed the complete dataset — single-pass Kaggle migration (dataframe -> DB)
if [ ! -f "$ROOT/dev.db" ]; then
  echo "Seeding the complete LeetCode dataset into $ROOT/dev.db ..."
else
  count=$(cd "$BACKEND" && DATABASE_URL="$DB_URL" python -c "from app.core.database import SessionLocal; from app.models import Problem; db=SessionLocal(); print(db.query(Problem).count())" 2>/dev/null || echo "0")
  echo "Existing DB with ~$count problems"
fi
(cd "$BACKEND" && DATABASE_URL="$DB_URL" python scripts/seed_database.py)

# pick ports — avoid clash with docker (8000/3000)
BACKEND_PORT=8001
FRONTEND_PORT=3001
if ss -ltn 2>/dev/null | grep -q ":8000 "; then
  echo "Port 8000 in use (likely Docker) — using $BACKEND_PORT for local dev"
fi
if ss -ltn 2>/dev/null | grep -q ":3000 "; then
  echo "Port 3000 in use (likely Docker) — using $FRONTEND_PORT for local dev"
fi

# kill any previous dev backend on that port
pkill -f "uvicorn app.main:app.*$BACKEND_PORT" 2>/dev/null || true
if command -v lsof >/dev/null 2>&1; then
  lsof -ti :$BACKEND_PORT | xargs kill 2>/dev/null || true
elif command -v fuser >/dev/null 2>&1; then
  fuser -k $BACKEND_PORT/tcp 2>/dev/null || true
fi
sleep 1
rm -f "$ROOT/.backend.pid"

# start backend in background (allow both 3000 and 3001 for flexibility)
echo "Starting backend on http://localhost:$BACKEND_PORT ..."
: > "$ROOT/backend.log"
# start without subshell-file race: cd, launch, capture PID directly
cd "$BACKEND"
DATABASE_URL="$DB_URL" CORS_ORIGINS="http://localhost:3000,http://localhost:3001,http://127.0.0.1:3000,http://127.0.0.1:3001" \
  nohup "$BACKEND/.venv/bin/uvicorn" app.main:app --host 0.0.0.0 --port $BACKEND_PORT --reload \
  > "$ROOT/backend.log" 2>&1 &
BACKEND_PID=$!
echo $BACKEND_PID > "$ROOT/.backend.pid"
cd "$ROOT"
if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
  echo "Failed to start backend (PID $BACKEND_PID not running) — check $ROOT/backend.log"
  cat "$ROOT/backend.log" | tail -50
  exit 1
fi
echo "Backend PID $BACKEND_PID  (log: $ROOT/backend.log)"
# deactivate venv if active
deactivate 2>/dev/null || true

# wait for backend health — verify both HTTP (require 2xx) and process liveness
echo -n "Waiting for backend"
backend_ready=0
for i in {1..30}; do
  if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    echo " failed — backend process $BACKEND_PID died"
    cat "$ROOT/backend.log" | tail -100
    exit 1
  fi
  if curl -fs http://localhost:$BACKEND_PORT/health >/dev/null 2>&1; then
    echo " — ready!"
    backend_ready=1
    break
  fi
  echo -n "."
  sleep 1
done
if [ "$backend_ready" -ne 1 ]; then
  echo " failed — timeout after 30s"
  cat "$ROOT/backend.log" | tail -100
  kill $BACKEND_PID 2>/dev/null || true
  exit 1
fi

# --- Frontend ---
echo ""
echo "--- Frontend setup ---"
cd "$FRONTEND"
if [ ! -d node_modules ]; then
  npm install
fi
echo "NEXT_PUBLIC_API_URL=http://localhost:$BACKEND_PORT" > .env.local
# kill any previous frontend on that port (free 3001 without touching docker's 3000)
if command -v lsof >/dev/null 2>&1; then
  lsof -ti :$FRONTEND_PORT | xargs kill 2>/dev/null || true
elif command -v fuser >/dev/null 2>&1; then
  fuser -k $FRONTEND_PORT/tcp 2>/dev/null || true
else
  pkill -f "next-server.*$FRONTEND_PORT" 2>/dev/null || true
fi
sleep 1
rm -f "$ROOT/.frontend.pid"
echo "Starting frontend on http://localhost:$FRONTEND_PORT ..."
: > "$ROOT/frontend.log"
PORT=$FRONTEND_PORT nohup npm run dev > "$ROOT/frontend.log" 2>&1 &
FRONTEND_PID=$!
echo $FRONTEND_PID > "$ROOT/.frontend.pid"
echo "Frontend PID $FRONTEND_PID  (log: $ROOT/frontend.log)"
# robust frontend wait — Next.js takes ~5-15s to compile
echo -n "Waiting for frontend"
frontend_ready=0
for i in {1..30}; do
  if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
    echo " — frontend process died, check frontend.log"
    cat "$ROOT/frontend.log" | tail -50
    break
  fi
  if curl -fs http://localhost:$FRONTEND_PORT >/dev/null 2>&1; then
    echo " — ready!"
    frontend_ready=1
    break
  fi
  echo -n "."
  sleep 1
done
if [ "$frontend_ready" -ne 1 ]; then
  echo " (frontend still compiling — check frontend.log)"
fi

# final verification: don't claim Running if backend died after health
if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
  echo "Backend died after startup — check backend.log"
  cat "$ROOT/backend.log" | tail -50
  exit 1
fi
if ! curl -fs http://localhost:$BACKEND_PORT/health >/dev/null 2>&1; then
  echo "Backend health re-check failed — check backend.log"
  cat "$ROOT/backend.log" | tail -50
  exit 1
fi

echo ""
echo "=========================================="
echo " ✓ Running!"
echo "   Frontend: http://localhost:$FRONTEND_PORT"
echo "   Backend:  http://localhost:$BACKEND_PORT  (docs: /docs)"
echo "   Health:   curl http://localhost:$BACKEND_PORT/health"
echo "   Env: .env.local → NEXT_PUBLIC_API_URL=http://localhost:$BACKEND_PORT"
echo ""
echo "   Logs: tail -f backend.log frontend.log"
echo "   Stop:  ./stop.sh  (or kill $BACKEND_PID $FRONTEND_PID)"
echo "   Docker still on 8000/3000 — local dev on $BACKEND_PORT/$FRONTEND_PORT avoids clash"
echo "=========================================="
echo "$BACKEND_PID $FRONTEND_PID" > "$ROOT/.dev.pids"
