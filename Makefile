.PHONY: dev stop docker seed health install db-upgrade db-current db-history db-downgrade
PYTHON := $(shell if [ -x backend/.venv/bin/python ]; then echo backend/.venv/bin/python; elif command -v python3 >/dev/null 2>&1; then echo python3; else echo python; fi)
ALEMBIC := $(shell if [ -x backend/.venv/bin/alembic ]; then echo backend/.venv/bin/alembic; else echo alembic; fi)

db-upgrade:
	DATABASE_URL=sqlite:///$$(pwd)/dev.db $(ALEMBIC) -c backend/alembic.ini upgrade head

db-upgrade-docker:
	DATABASE_URL=postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker $(ALEMBIC) -c backend/alembic.ini upgrade head

db-current:
	$(ALEMBIC) -c backend/alembic.ini current

db-history:
	$(ALEMBIC) -c backend/alembic.ini history

db-downgrade:
	DATABASE_URL=sqlite:///$$(pwd)/dev.db $(ALEMBIC) -c backend/alembic.ini downgrade base

dev:
	./dev.sh

stop:
	./stop.sh

docker:
	./run-docker.sh

docker-build:
	./run-docker.sh --build

# Local SQLite (dev.db) — used by ./dev.sh (port 8001)
seed:
	DATABASE_URL=sqlite:///$$(pwd)/dev.db $(PYTHON) backend/scripts/seed_database.py

seed-force:
	DATABASE_URL=sqlite:///$$(pwd)/dev.db $(PYTHON) backend/scripts/seed_database.py --force

# Single-pass Kaggle migration: dataframe -> DB directly, no JSON cache (kagglehub caches download itself)
# Local SQLite targets (fill dev.db):
migrate:
	DATABASE_URL=sqlite:///$$(pwd)/dev.db $(PYTHON) backend/scripts/backfill_kaggle_leetcode_problems.py

migrate-force:
	DATABASE_URL=sqlite:///$$(pwd)/dev.db $(PYTHON) backend/scripts/backfill_kaggle_leetcode_problems.py --force

# Docker Postgres targets (fill the Docker DB at localhost:5432 or via container exec).
# These fix the bug where `make migrate` only filled dev.db — use these for Docker:
# Host-side via exposed port (no docker exec needed, works even if user not in docker group):
migrate-docker:
	DATABASE_URL=postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker $(PYTHON) backend/scripts/backfill_kaggle_leetcode_problems.py

migrate-docker-force:
	DATABASE_URL=postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker $(PYTHON) backend/scripts/backfill_kaggle_leetcode_problems.py --force

# Container-side via docker compose exec (requires docker access, uses internal host 'db'):
migrate-exec:
	docker compose exec backend python scripts/backfill_kaggle_leetcode_problems.py

migrate-exec-force:
	docker compose exec backend python scripts/backfill_kaggle_leetcode_problems.py --force

# Seed the Docker Postgres DB (host-side via localhost:5432):
seed-docker:
	DATABASE_URL=postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker $(PYTHON) backend/scripts/seed_database.py

seed-docker-force:
	DATABASE_URL=postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker $(PYTHON) backend/scripts/seed_database.py --force

seed-exec:
	docker compose exec backend python scripts/seed_database.py

seed-exec-force:
	docker compose exec backend python scripts/seed_database.py --force

# Quotes DB — Hugging Face asuender/motivational-quotes (local SQLite)
quotes:
	DATABASE_URL=sqlite:///$$(pwd)/dev.db $(PYTHON) backend/scripts/backfill_huggingface_quotes.py

quotes-force:
	DATABASE_URL=sqlite:///$$(pwd)/dev.db $(PYTHON) backend/scripts/backfill_huggingface_quotes.py --force

quotes-dry:
	DATABASE_URL=sqlite:///$$(pwd)/dev.db $(PYTHON) backend/scripts/backfill_huggingface_quotes.py --dry-run --limit 3

# Quotes for Docker Postgres (host-side via localhost:5432):
quotes-docker:
	DATABASE_URL=postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker $(PYTHON) backend/scripts/backfill_huggingface_quotes.py

quotes-docker-force:
	DATABASE_URL=postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker $(PYTHON) backend/scripts/backfill_huggingface_quotes.py --force

quotes-exec:
	docker compose exec backend python scripts/backfill_huggingface_quotes.py

quotes-exec-force:
	docker compose exec backend python scripts/backfill_huggingface_quotes.py --force

health:
	curl -s http://localhost:8000/health | $(PYTHON) -m json.tool
	curl -s "http://localhost:8000/problems/?limit=1" | $(PYTHON) -m json.tool | head -20

health-docker:
	curl -s http://localhost:8000/health | $(PYTHON) -m json.tool
	curl -s "http://localhost:8000/problems/?limit=1" | $(PYTHON) -m json.tool | head -20
	@echo "Docker DB check:"
	DATABASE_URL=postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker $(PYTHON) -c "from sqlalchemy import create_engine, text; e=create_engine('postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker'); c=e.connect(); print(f\"Docker DB problems: {c.execute(text('SELECT COUNT(*) FROM problems')).scalar()}\")"

install:
	cd backend && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
	cd frontend && npm install

clean:
	rm -f dev.db backend.log frontend.log .dev.pids
	rm -rf backend/.venv
