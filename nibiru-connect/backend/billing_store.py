"""Durable, account-scoped Stripe state using SYNQ's SQLite/Turso store."""
import sqlite3
from contextlib import contextmanager

from fastapi import HTTPException

from .offers import _connection


@contextmanager
def billing_db(*, write=False):
    db = None
    try:
        db = _connection(readonly=not write)
        if db is not None:
            db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            if write:
                db.execute("""CREATE TABLE IF NOT EXISTS synq_billing_accounts (
                    mode TEXT NOT NULL, owner TEXT NOT NULL, customer TEXT NOT NULL,
                    revision INTEGER NOT NULL DEFAULT 0, status TEXT, interval TEXT,
                    period_end INTEGER, cancel_at INTEGER, synced_at INTEGER NOT NULL DEFAULT 0,
                    checkout_key TEXT, checkout_price TEXT, checkout_interval TEXT,
                    checkout_locale TEXT, checkout_expires INTEGER, checkout_id TEXT,
                    checkout_window INTEGER NOT NULL DEFAULT 0, checkout_count INTEGER NOT NULL DEFAULT 0,
                    PRIMARY KEY (mode, owner), UNIQUE (mode, customer))""")
                db.execute("""CREATE TABLE IF NOT EXISTS synq_billing_events (
                    mode TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY (mode, id))""")
                db.execute("""CREATE TABLE IF NOT EXISTS synq_billing_presets (
                    mode TEXT NOT NULL, owner TEXT NOT NULL, id TEXT NOT NULL,
                    name TEXT NOT NULL, preferences TEXT NOT NULL, created INTEGER NOT NULL,
                    PRIMARY KEY (mode, owner, id))""")
            elif not db.execute("SELECT 1 FROM sqlite_master WHERE name='synq_billing_accounts'").fetchone():
                db.close()
                db = None
        yield db
        if write:
            db.commit()
    except (OSError, sqlite3.Error):
        raise HTTPException(503, "billing_storage_unavailable") from None
    finally:
        if db is not None:
            db.close()


def account(db, mode, owner):
    if db is None:
        return None
    row = db.execute("SELECT * FROM synq_billing_accounts WHERE mode=? AND owner=?", (mode, owner)).fetchone()
    return dict(row) if row else None


def read_account(mode, owner):
    with billing_db() as db:
        return account(db, mode, owner)
