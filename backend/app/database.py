import os
import time
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, declarative_base
from sqlalchemy.exc import OperationalError
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker")

def _make_engine(url: str):
    if url.startswith("postgresql"):
        # pool_pre_ping handles stale connections after DB restarts
        # connect_args with keepalives helps quickly detect dead DB
        return create_engine(
            url,
            pool_pre_ping=True,
            pool_recycle=300,
            pool_size=5,
            max_overflow=5,
            connect_args={"connect_timeout": 5, "keepalives": 1, "keepalives_idle": 30, "keepalives_interval": 10},
        )
    else:
        return create_engine(url, connect_args={"check_same_thread": False} if "sqlite" in url else {})

engine = _make_engine(DATABASE_URL)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def wait_for_db(retries: int = 30, interval: float = 2.0):
    """Block until DB is reachable. Used at startup when DB container is still booting."""
    for i in range(1, retries + 1):
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            print(f"DB ready after {i} attempt(s)")
            return True
        except OperationalError as e:
            print(f"DB not ready ({i}/{retries}): {e} — retrying in {interval}s")
            time.sleep(interval)
    print("DB wait timeout — continuing anyway, app may retry on next request")
    return False
