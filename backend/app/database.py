import os
import logging
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

load_dotenv()

logger = logging.getLogger("ekisaan.db")

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
canonical_sqlite_path = os.path.join(BACKEND_DIR, "ekisaan.db").replace("\\", "/")
canonical_db_url = f"sqlite:///{canonical_sqlite_path}"

DATABASE_URL = os.getenv("DATABASE_URL", canonical_db_url)
if not DATABASE_URL or DATABASE_URL == "sqlite:///./ekisaan.db" or DATABASE_URL.startswith("sqlite:///."):
    DATABASE_URL = canonical_db_url

# If using SQLite, ensure proper connect_args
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
    logger.warning(f"Could not connect to {DATABASE_URL}: {e}. Falling back to SQLite.")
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

