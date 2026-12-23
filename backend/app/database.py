import os
import re
import logging
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

load_dotenv()

logger = logging.getLogger("ekisaan.db")

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
canonical_sqlite_path = os.path.join(BACKEND_DIR, "ekisaan.db").replace("\\", "/")
canonical_db_url = f"sqlite:///{canonical_sqlite_path}"


def redact_db_url(url: str) -> str:
    """Masks userinfo credentials in database URLs before logging."""
    if not url:
        return ""
    return re.sub(r"://([^:/?#]+):([^@/?#]+)@", r"://***:***@", url)


def normalize_database_url(raw_url: str) -> str:
    """Normalizes PostgreSQL URLs to use psycopg2 and enforces SSL on Neon."""
    url = (raw_url or "").strip()
    if not url or url == "sqlite:///./ekisaan.db" or url.startswith("sqlite:///."):
        return canonical_db_url
    if url.startswith("postgres://"):
        url = "postgresql+psycopg2://" + url[len("postgres://"):]
    elif url.startswith("postgresql://"):
        url = "postgresql+psycopg2://" + url[len("postgresql://"):]
    if url.startswith("postgresql") and "neon.tech" in url and "sslmode=" not in url:
        url += ("&" if "?" in url else "?") + "sslmode=require"
    return url


DATABASE_URL = normalize_database_url(os.getenv("DATABASE_URL", canonical_db_url))

connect_args = {}
if DATABASE_URL.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

try:
    engine = create_engine(
        DATABASE_URL,
        connect_args=connect_args,
        pool_pre_ping=True,
    )
except Exception as e:
    safe_url = redact_db_url(DATABASE_URL)
    if DATABASE_URL.startswith("postgresql"):
        logger.error(f"PostgreSQL engine initialization failed for {safe_url}: {type(e).__name__}")
        raise
    logger.warning(f"Could not initialize SQLite engine ({safe_url}): {type(e).__name__}. Using canonical SQLite.")
    DATABASE_URL = canonical_db_url
    engine = create_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False},
        pool_pre_ping=True,
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
