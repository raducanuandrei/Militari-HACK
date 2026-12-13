"""One non-renewing QYS budget for all workers connected to the same Turso DB.

Each committed debit reserves $0.20 of the $1 allowance. This counts calls,
not invoices: the caller must bound the provider request, disable retries and
never dispatch without a successful reserve(). No refund on provider failure
or ambiguous commit. There is deliberately no local fallback or reset API.

Only cache public reports. Key them by the SHA-256 hexdigest of the normalized
public query (including schema version and language), never by user identity.
Look up the cache before reserving; it remains readable after the last debit.
"""
from contextlib import contextmanager
import re
import sqlite3

from . import durable_db

_MAX_DEBITS = 5
_MAX_BYTES = 64 * 1024


class QuotaUnavailable(RuntimeError):
    """No authoritative ledger result; the caller must not start a paid call."""


@contextmanager
def _store():
    try:
        config = durable_db.remote_config()
        if not config:
            raise QuotaUnavailable("QYS requires durable storage.")
        db = durable_db.connect_remote(config)
        try:
            yield db
        finally:
            db.close()
    except (OSError, sqlite3.Error):
        raise QuotaUnavailable("QYS storage is unavailable.") from None


def _exists(db, name: str) -> bool:
    return db.execute(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", (name,)
    ).fetchone() is not None


def available() -> bool:
    """Read-only hint, not authorization. An unused database has the full budget."""
    try:
        with _store() as db:
            if not _exists(db, "synq_qys_quota"):
                return True
            row = db.execute("SELECT debits FROM synq_qys_quota WHERE id = 1").fetchone()
            return row is None or (type(row[0]) is int and 1 <= row[0] < _MAX_DEBITS)
    except QuotaUnavailable:
        return False


def reserve() -> bool:
    """True only after commit; False on exhaustion. Never retry a failed write."""
    with _store() as db:
        db.execute(f"""CREATE TABLE IF NOT EXISTS synq_qys_quota (
            id INTEGER PRIMARY KEY CHECK(id = 1),
            debits INTEGER NOT NULL CHECK(typeof(debits) = 'integer'
                                          AND debits BETWEEN 1 AND {_MAX_DEBITS})
        )""")
        # A single write, not a check followed by an update. Consume RETURNING
        # fully before commit; libSQL rowcount is not reliable for this query.
        rows = db.execute("""INSERT INTO synq_qys_quota (id, debits) VALUES (1, 1)
            ON CONFLICT(id) DO UPDATE SET debits = debits + 1
            WHERE debits < ? RETURNING debits""", (_MAX_DEBITS,)).fetchall()
        db.commit()
        return bool(rows)


def _check_key(key: str) -> None:
    if not isinstance(key, str) or not re.fullmatch(r"[a-f0-9]{64}", key):
        raise ValueError("QYS cache keys must be lowercase SHA-256 digests.")


def get_cached(key: str) -> str | None:
    """Read a public response without spending credit or creating tables."""
    _check_key(key)
    with _store() as db:
        if not _exists(db, "synq_qys_cache"):
            return None
        row = db.execute("SELECT payload FROM synq_qys_cache WHERE digest = ?", (key,)).fetchone()
        return None if row is None else row[0]


def store_cached(key: str, payload: str) -> None:
    """First published result wins. A cache entry can only occupy a paid slot."""
    _check_key(key)
    if (not isinstance(payload, str) or not payload or len(payload) > _MAX_BYTES
            or len(payload.encode("utf-8")) > _MAX_BYTES):
        raise ValueError("QYS public reports must fit in 64 KiB.")
    with _store() as db:
        db.execute(f"""CREATE TABLE IF NOT EXISTS synq_qys_cache (
            digest TEXT PRIMARY KEY NOT NULL CHECK(length(digest) = 64),
            payload TEXT NOT NULL CHECK(length(CAST(payload AS BLOB)) BETWEEN 1 AND {_MAX_BYTES})
        )""")
        # The count and insert share one atomic write, including for different
        # keys arriving together. Never evict successful reports at exhaustion.
        db.execute("""INSERT INTO synq_qys_cache (digest, payload)
            SELECT ?, ? WHERE (SELECT COUNT(*) FROM synq_qys_cache)
                < (SELECT MIN(debits, ?) FROM synq_qys_quota WHERE id = 1)
            ON CONFLICT(digest) DO NOTHING""", (key, payload, _MAX_DEBITS))
        db.commit()
