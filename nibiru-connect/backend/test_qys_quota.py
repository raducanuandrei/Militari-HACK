"""Non-network QYS ledger regressions, including independent worker connections."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

from . import durable_db, qys_quota as quota


def digest(number=0):
    return sha256(f"public query {number}".encode()).hexdigest()


class QysQuotaTests(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.path = Path(work.name) / "shared.db"
        self.durable_db_connect = durable_db.connect_remote
        self.config = patch.object(durable_db, "remote_config",
                                   return_value=("libsql://synthetic.turso.io", "test-token"))
        self.config.start()
        self.addCleanup(self.config.stop)
        self.connection = patch.object(durable_db, "connect_remote",
                                       side_effect=lambda _: sqlite3.connect(self.path, timeout=10))
        self.open_db = self.connection.start()
        self.addCleanup(self.connection.stop)

    def test_read_only_probe_and_cache_miss_do_not_initialize(self):
        with sqlite3.connect(self.path) as db:
            db.execute("CREATE TABLE unrelated (id INTEGER)")
        self.open_db.side_effect = lambda _: sqlite3.connect(self.path.as_uri() + "?mode=ro", uri=True)
        self.assertTrue(quota.available())
        self.assertIsNone(quota.get_cached(digest()))
        with self.assertRaises(quota.QuotaUnavailable):
            quota.reserve()
        with sqlite3.connect(self.path) as db:
            self.assertEqual(db.execute("SELECT name FROM sqlite_master").fetchall(), [("unrelated",)])

    def test_unconfigured_and_broken_storage_fail_closed(self):
        with patch.object(durable_db, "remote_config", return_value=None):
            self.assertFalse(quota.available())
            with self.assertRaises(quota.QuotaUnavailable):
                quota.reserve()
            with self.assertRaises(quota.QuotaUnavailable):
                quota.get_cached(digest())
            self.open_db.assert_not_called()
        self.open_db.side_effect = sqlite3.OperationalError("sensitive connection details")
        self.assertFalse(quota.available())
        with self.assertRaises(quota.QuotaUnavailable) as error:
            quota.reserve()
        self.assertNotIn("sensitive", str(error.exception))
        self.assertFalse(self.path.exists())

    def test_concurrent_workers_share_exactly_five_nonrenewing_debits(self):
        with ThreadPoolExecutor(max_workers=12) as workers:
            results = list(workers.map(lambda _: quota.reserve(), range(32)))
        self.assertEqual(sum(results), 5)
        self.assertFalse(quota.available())
        self.assertFalse(quota.reserve())
        with sqlite3.connect(self.path) as db:
            self.assertEqual(db.execute("SELECT * FROM synq_qys_quota").fetchall(), [(1, 5)])

    def test_ambiguous_commit_does_not_authorize_or_retry(self):
        class LostAck(sqlite3.Connection):
            def commit(self):
                super().commit()
                raise sqlite3.OperationalError("lost confirmation")

        self.open_db.side_effect = lambda _: sqlite3.connect(self.path, factory=LostAck)
        with self.assertRaises(quota.QuotaUnavailable):
            quota.reserve()
        self.assertEqual(self.open_db.call_count, 1)
        with sqlite3.connect(self.path) as db:
            self.assertEqual(db.execute("SELECT debits FROM synq_qys_quota").fetchone(), (1,))

    def test_cache_is_bounded_by_paid_slots_and_available_at_exhaustion(self):
        self.assertTrue(quota.reserve())
        quota.store_cached(digest(), "first")
        quota.store_cached(digest(), "different")
        quota.store_cached(digest(1), "no paid slot")
        self.assertIsNone(quota.get_cached(digest(1)))
        self.assertTrue(quota.available())
        for _ in range(4):
            self.assertTrue(quota.reserve())  # provider failures would not refund these
        self.assertFalse(quota.reserve())
        with ThreadPoolExecutor(max_workers=8) as workers:
            list(workers.map(lambda i: quota.store_cached(digest(i), "report"), range(1, 20)))
        self.assertEqual(quota.get_cached(digest()), "first")
        with sqlite3.connect(self.path) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM synq_qys_cache").fetchone(), (5,))
        self.assertFalse(quota.reserve())

    def test_cache_rejects_raw_queries_and_limits_utf8_bytes(self):
        for invalid in ("user@example.com", digest().upper(), "0" * 63, "g" * 64, None):
            with self.assertRaises(ValueError):
                quota.get_cached(invalid)
            with self.assertRaises(ValueError):
                quota.store_cached(invalid, "{}")
        boundary = "ș" * 32768
        for invalid in (None, "", boundary + "x"):
            with self.assertRaises(ValueError):
                quota.store_cached(digest(), invalid)
        self.open_db.assert_not_called()
        self.assertTrue(quota.reserve())
        quota.store_cached(digest(), boundary)
        self.assertEqual(quota.get_cached(digest()), boundary)

    def test_vendor_adapter_handles_returning_and_immutable_cache(self):
        # Exercise the actual libSQL adapter against a disposable local file,
        # not a service, production database or real quota.
        import libsql
        connector = libsql.connect
        self.open_db.side_effect = self.durable_db_connect
        with patch.object(libsql, "connect", side_effect=lambda *a, **k: connector(str(self.path))):
            self.assertTrue(quota.available())
            self.assertIsNone(quota.get_cached(digest()))
            for i in range(5):
                self.assertTrue(quota.reserve())
                quota.store_cached(digest(i), f"public report {i}")
            self.assertFalse(quota.reserve())
            self.assertFalse(quota.available())
            self.assertEqual(quota.get_cached(digest(4)), "public report 4")
