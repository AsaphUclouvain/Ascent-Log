#!/usr/bin/env bash
set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"
KAGGLE_CACHE="${KAGGLE_CACHE:-$HOME/.cache/kagglehub}"
BUILD_FLAG="--no-build"
if [[ "${1:-}" == "--build" ]]; then
  BUILD_FLAG="--build"
fi

# fix docker permission if needed
if ! docker ps >/dev/null 2>&1; then
  echo "Docker needs sudo — trying with sudo..."
  DOCKER="sudo docker"
  COMPOSE="sudo env KAGGLE_CACHE=$KAGGLE_CACHE docker compose"
else
  DOCKER="docker"
  COMPOSE="docker compose"
fi

echo "== Ascent Log — Docker (Postgres) =="
$COMPOSE down 2>/dev/null || true
echo "Stopping Postgresql daemon..."
sudo systemctl stop postgresql
if [[ "$BUILD_FLAG" == "--build" ]]; then
  echo "Building and starting..."
else
  echo "Starting existing images..."
fi
$COMPOSE up "$BUILD_FLAG" -d
echo "Waiting for db healthy..."
# Try multiple container name patterns (compose project name varies: leetcodedatabase, LeetCodeDataBase, etc.)
for i in {1..30}; do
  # Prefer dynamic lookup via compose ps -q if available
  db_id=$($COMPOSE ps -q db 2>/dev/null | head -1)
  if [ -n "$db_id" ]; then
    status=$($DOCKER inspect --format='{{.State.Health.Status}}' "$db_id" 2>/dev/null || echo "starting")
  else
    status=$($DOCKER inspect --format='{{.State.Health.Status}}' leetcodedatabase-db-1 2>/dev/null || $DOCKER inspect --format='{{.State.Health.Status}}' leetcodedatabase_db_1 2>/dev/null || echo "starting")
  fi
  if [ "$status" = "healthy" ]; then
    echo "DB healthy!"
    break
  fi
  echo -n "."
  sleep 2
done
# Wait for backend http health as well (uvicorn reload can take time)
echo "Waiting for backend health..."
for i in {1..30}; do
  if curl -fs http://localhost:8000/health >/dev/null 2>&1; then
    echo "Backend healthy!"
    break
  fi
  echo -n "."
  sleep 2
done
echo "Seeding the complete LeetCode dataset (Docker Postgres)..."
# Primary: try inside container (uses internal host 'db')
set +e
$COMPOSE exec backend python scripts/seed_database.py
seed_status=$?
set -e
if [ $seed_status -ne 0 ]; then
  echo "Container exec seed failed (status $seed_status) — trying host-side fallback via localhost:5432..."
  # Fallback: run seed from host targeting exposed postgres port
  # Use backend venv if available, else system python
  if [ -x "$ROOT/backend/.venv/bin/python" ]; then
    PYTHON="$ROOT/backend/.venv/bin/python"
  else
    PYTHON="python3"
  fi
  # Ensure DATABASE_URL points to Docker postgres via host port
  DATABASE_URL=postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker $PYTHON "$ROOT/backend/scripts/seed_database.py" || {
    echo "Host-side seed also failed — trying direct backfill..."
    DATABASE_URL=postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker $PYTHON "$ROOT/backend/scripts/backfill_kaggle_leetcode_problems.py" --force || true
  }
else
  echo "Seed via container exec succeeded."
fi
# Final verification: count problems via host postgres (if reachable)
echo "Verifying Docker DB..."
if [ -x "$ROOT/backend/.venv/bin/python" ]; then
  PYTHON="$ROOT/backend/.venv/bin/python"
else
  PYTHON="python3"
fi
DATABASE_URL=postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker $PYTHON -c "from sqlalchemy import create_engine, text; e=create_engine('postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker'); c=e.connect(); print(f\"Docker DB problems: {c.execute(text('SELECT COUNT(*) FROM problems')).scalar()}\") ; c.close()" 2>&1 || echo "Could not verify count (DB may still be starting)"
echo ""
echo "✓ Running!"
echo "  Frontend: http://localhost:3000"
echo "  Backend:  http://localhost:8000/docs"
echo "  Start without rebuilding: ./run-docker.sh"
echo "  Rebuild images explicitly: ./run-docker.sh --build"
echo "  Logs: $COMPOSE logs -f"
echo "  Stop: $COMPOSE down"
echo ""
echo "  If Docker DB is still empty (0 problems), run one of:"
echo "    make migrate-docker-force   # host-side via localhost:5432"
echo "    make migrate-exec-force     # inside container via 'db' host"
