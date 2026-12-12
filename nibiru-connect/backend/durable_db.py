"""Remote SQLite for Vercel; local installs still use the standard sqlite3 driver."""
import os
import sqlite3
from urllib.parse import urlsplit


def remote_config():
    url = os.environ.get("TURSO_DATABASE_URL", "").strip()
    token = os.environ.get("TURSO_AUTH_TOKEN", "").strip()
    if not url and not token:
        if os.environ.get("VERCEL") == "1":
            raise sqlite3.OperationalError("Persistent storage has not been configured.")
        return None
    try:
        parts = urlsplit(url)
        valid = (parts.scheme in ("https", "libsql") and parts.hostname
                 and parts.hostname.endswith(".turso.io")
                 and not (parts.username or parts.password or parts.query or parts.fragment)
                 and parts.port in (None, 443) and parts.path in ("", "/"))
    except ValueError:
        valid = False
    if not valid or not token:
        raise sqlite3.OperationalError("Persistent storage configuration is incomplete.")
    return url, token


class _Row(tuple):
    def __new__(cls, values, names):
        row = super().__new__(cls, values)
        row._names = names
        return row

    def __getitem__(self, value):
        if isinstance(value, str):
            try:
                value = [name.lower() for name in self._names].index(value.lower())
            except ValueError:
                raise IndexError("No matching column.") from None
        return super().__getitem__(value)

    def keys(self):
        return self._names


class _Cursor:
    def __init__(self, cursor, errors):
        self._cursor = cursor
        self._errors = errors
        self._names = tuple(c[0] for c in (cursor.description or ()))

    def fetchone(self):
        try:
            row = self._cursor.fetchone()
        except self._errors:
            raise sqlite3.OperationalError("Persistent storage read failed.") from None
        return None if row is None else _Row(row, self._names)

    def fetchall(self):
        return list(self)

    def __iter__(self):
        while (row := self.fetchone()) is not None:
            yield row

    @property
    def rowcount(self):
        return self._cursor.rowcount

    @property
    def lastrowid(self):
        return self._cursor.lastrowid


class _Connection:
    def __init__(self, connection, error):
        self._connection = connection
        self._errors = (error, ValueError, RuntimeError)

    def execute(self, query, parameters=()):
        try:
            return _Cursor(self._connection.execute(query, parameters), self._errors)
        except self._errors:
            raise sqlite3.OperationalError("Persistent storage request failed.") from None

    def commit(self):
        try:
            self._connection.commit()
        except self._errors:
            raise sqlite3.OperationalError("Persistent storage commit failed.") from None

    def close(self):
        try:
            self._connection.close()
        except self._errors:
            # Do not log request SQL, user data or connection credentials.
            pass


def connect_remote(config):
    try:
        import libsql
    except ImportError:
        raise sqlite3.OperationalError("Persistent storage driver is unavailable.") from None
    url, token = config
    try:
        return _Connection(libsql.connect(url, auth_token=token), libsql.Error)
    except (libsql.Error, ValueError, RuntimeError, OSError):
        raise sqlite3.OperationalError("Persistent storage is unreachable.") from None
