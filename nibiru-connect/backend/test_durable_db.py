import os
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from . import durable_db, member_connect, offers


class DurableStorageTests(unittest.TestCase):
    def test_vercel_never_falls_back_to_temp_sqlite(self):
        with patch.dict(os.environ, {"VERCEL": "1"}, clear=True):
            with self.assertRaises(sqlite3.OperationalError):
                offers._connection()

    def test_partial_or_misdirected_configuration_fails(self):
        for env in (
            {"TURSO_DATABASE_URL": "libsql://synq.example.turso.io"},
            {"TURSO_AUTH_TOKEN": "synthetic-token"},
            {"TURSO_DATABASE_URL": "https://example.net", "TURSO_AUTH_TOKEN": "synthetic-token"},
        ):
            with self.subTest(env=env), patch.dict(os.environ, env, clear=True):
                with self.assertRaises(sqlite3.OperationalError):
                    durable_db.remote_config()

    def test_vendor_driver_preserves_transaction_and_row_semantics(self):
        # Exercise the actual libSQL driver against a disposable file because
        # this suite never receives cloud credentials or sends network traffic.
        import libsql
        connector = libsql.connect
        config = {"VERCEL": "1", "TURSO_DATABASE_URL": "libsql://synthetic.turso.io",
                  "TURSO_AUTH_TOKEN": "synthetic-token"}
        with tempfile.TemporaryDirectory() as work, patch.dict(os.environ, config, clear=True):
            target = Path(work) / "vendor.sqlite"
            with patch.object(libsql, "connect", side_effect=lambda *a, **k: connector(str(target))) as opening:
                with member_connect._store(write=True) as db:
                    db.execute("INSERT INTO synq_listings VALUES(?,?,?,?,?)",
                               ("artist", "only-owner", "r1", "{}", 1))
                with member_connect._store() as db:
                    row = db.execute("SELECT partner AS Partner, holder FROM synq_listings").fetchone()
                    self.assertEqual(row["partner"], "artist")
                    self.assertEqual(row[1], "only-owner")
                    self.assertEqual(dict(row), {"Partner": "artist", "holder": "only-owner"})
                with self.assertRaises(ValueError):
                    with member_connect._store(write=True) as db:
                        db.execute("DELETE FROM synq_listings")
                        raise ValueError("Cancel transaction")
                with member_connect._store() as db:
                    self.assertEqual(db.execute("SELECT COUNT(*) FROM synq_listings").fetchone()[0], 1)
                self.assertGreaterEqual(opening.call_count, 4)
                opening.assert_called_with(config["TURSO_DATABASE_URL"], auth_token=config["TURSO_AUTH_TOKEN"])
