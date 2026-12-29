import os

from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv(
    "DATABASE_URL", "postgresql://leetcode:leetcode@localhost:5432/leetcode_tracker"
)

CORS_ORIGINS = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:3000,http://localhost:3001,http://127.0.0.1:3000,http://127.0.0.1:3001",
)

# Auth: opaque session cookie. COOKIE_SECURE must be true behind HTTPS (Render).
SESSION_COOKIE_NAME = os.getenv("SESSION_COOKIE_NAME", "ascent_session")
SESSION_DAYS = int(os.getenv("SESSION_DAYS", "30"))
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() in ("1", "true", "yes")
# Comma-separated emails allowed to edit/delete shared catalog data (problems, quotes).
ADMIN_EMAILS = {e.strip().lower() for e in os.getenv("ADMIN_EMAILS", "").split(",") if e.strip()}
ALLOW_SIGNUP = os.getenv("ALLOW_SIGNUP", "true").lower() in ("1", "true", "yes")
# Toolbox executes user-submitted Python code in a subprocess; keep disabled in
# multi-tenant production unless replaced with a hardened external sandbox.
ENABLE_TOOLBOX = os.getenv("ENABLE_TOOLBOX", "false").lower() in ("1", "true", "yes")
# Comma-separated proxy IPs allowed to supply X-Forwarded-For; empty trusts only the socket peer.
TRUSTED_PROXY_IPS = {ip.strip() for ip in os.getenv("TRUSTED_PROXY_IPS", "").split(",") if ip.strip()}
# When running behind a single trusted reverse proxy (e.g. Render), set to 1 so we read the rightmost client hop.
TRUST_PROXY_HOPS = int(os.getenv("TRUST_PROXY_HOPS", "0"))
RATE_LIMIT_MAX_KEYS = int(os.getenv("RATE_LIMIT_MAX_KEYS", "10000"))
MAX_IMAGE_BYTES = int(os.getenv("MAX_IMAGE_BYTES", str(10 * 1024 * 1024)))
MAX_USER_IMAGE_BYTES = int(os.getenv("MAX_USER_IMAGE_BYTES", str(100 * 1024 * 1024)))
