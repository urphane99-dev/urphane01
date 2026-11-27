"""Accès base de données.

- Production : Turso via l'API HTTP « Hrana over HTTP » (aucune dépendance native,
  idéal pour les fonctions serverless Vercel).
- Développement : fichier SQLite local (module standard `sqlite3`).

Les deux implémentations exposent la même interface : `query`, `execute`, `batch`.
"""
from __future__ import annotations

import base64
import os
import sqlite3
import threading
from dataclasses import dataclass
from typing import Any, Sequence

import httpx

from .config import settings

Params = Sequence[Any]
Statement = tuple[str, Params]


@dataclass
class ExecResult:
    last_id: int | None
    rowcount: int


class Database:
    """Interface commune."""

    def run_batch(self, statements: list[Statement]) -> list[tuple[list[dict], ExecResult]]:
        raise NotImplementedError

    # -- helpers --------------------------------------------------------------
    def query(self, sql: str, params: Params = ()) -> list[dict]:
        return self.run_batch([(sql, params)])[0][0]

    def query_one(self, sql: str, params: Params = ()) -> dict | None:
        rows = self.query(sql, params)
        return rows[0] if rows else None

    def execute(self, sql: str, params: Params = ()) -> ExecResult:
        return self.run_batch([(sql, params)])[0][1]

    def batch(self, statements: list[Statement]) -> None:
        """Exécute plusieurs instructions dans une transaction atomique."""
        self.run_batch(statements)


# ---------------------------------------------------------------------------
# SQLite local
# ---------------------------------------------------------------------------
class SQLiteDatabase(Database):
    def __init__(self, path: str) -> None:
        folder = os.path.dirname(path)
        if folder:
            os.makedirs(folder, exist_ok=True)
        self._conn = sqlite3.connect(path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA foreign_keys = ON")
        self._lock = threading.Lock()

    def run_batch(self, statements: list[Statement]):
        with self._lock:
            out: list[tuple[list[dict], ExecResult]] = []
            try:
                for sql, params in statements:
                    cur = self._conn.execute(sql, tuple(params))
                    rows = [dict(r) for r in cur.fetchall()] if cur.description else []
                    out.append((rows, ExecResult(cur.lastrowid, max(cur.rowcount, 0))))
                self._conn.commit()
            except Exception:
                self._conn.rollback()
                raise
            return out


# ---------------------------------------------------------------------------
# Turso (HTTP)
# ---------------------------------------------------------------------------
class TursoError(RuntimeError):
    pass


def _encode_arg(value: Any) -> dict:
    if value is None:
        return {"type": "null"}
    if isinstance(value, bool):
        return {"type": "integer", "value": str(int(value))}
    if isinstance(value, int):
        return {"type": "integer", "value": str(value)}
    if isinstance(value, float):
        return {"type": "float", "value": value}
    return {"type": "text", "value": str(value)}


def _decode_value(cell: dict) -> Any:
    t = cell.get("type")
    if t == "null":
        return None
    if t == "integer":
        return int(cell["value"])
    if t == "float":
        return float(cell["value"])
    if t == "blob":
        return base64.b64decode(cell["value"] + "==")
    return cell.get("value")


def _decode_result(result: dict | None) -> tuple[list[dict], ExecResult]:
    if not result:
        return [], ExecResult(None, 0)
    cols = [c.get("name") for c in result.get("cols", [])]
    rows = [
        {cols[i]: _decode_value(cell) for i, cell in enumerate(row)}
        for row in result.get("rows", [])
    ]
    last = result.get("last_insert_rowid")
    return rows, ExecResult(int(last) if last is not None else None, result.get("affected_row_count", 0) or 0)


class TursoDatabase(Database):
    def __init__(self, url: str, token: str) -> None:
        base = url.replace("libsql://", "https://", 1).replace("wss://", "https://", 1).rstrip("/")
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        self._client = httpx.Client(base_url=base, headers=headers, timeout=20.0)

    @staticmethod
    def _stmt(sql: str, params: Params) -> dict:
        return {"sql": sql, "args": [_encode_arg(p) for p in params]}

    def _pipeline(self, requests: list[dict]) -> list[dict]:
        resp = self._client.post("/v2/pipeline", json={"requests": requests + [{"type": "close"}]})
        if resp.status_code >= 400:
            raise TursoError(f"Turso HTTP {resp.status_code}: {resp.text[:300]}")
        results = resp.json().get("results", [])
        for r in results:
            if r.get("type") == "error":
                raise TursoError(r.get("error", {}).get("message", "Erreur Turso"))
        return results

    def run_batch(self, statements: list[Statement]):
        if len(statements) == 1:
            sql, params = statements[0]
            res = self._pipeline([{"type": "execute", "stmt": self._stmt(sql, params)}])
            return [_decode_result(res[0]["response"]["result"])]

        # Transaction atomique : BEGIN, instructions (chaînées), COMMIT, sinon ROLLBACK.
        steps: list[dict] = [{"stmt": {"sql": "BEGIN"}}]
        for i, (sql, params) in enumerate(statements):
            steps.append({"stmt": self._stmt(sql, params), "condition": {"type": "ok", "step": i}})
        last_user = len(statements)
        steps.append({"stmt": {"sql": "COMMIT"}, "condition": {"type": "ok", "step": last_user}})
        commit_idx = last_user + 1
        steps.append(
            {
                "stmt": {"sql": "ROLLBACK"},
                "condition": {"type": "not", "cond": {"type": "ok", "step": commit_idx}},
            }
        )
        res = self._pipeline([{"type": "batch", "batch": {"steps": steps}}])
        result = res[0]["response"]["result"]
        errors = result.get("step_errors", [])
        for err in errors[: commit_idx + 1]:
            if err:
                raise TursoError(err.get("message", "Erreur Turso"))
        step_results = result.get("step_results", [])
        return [_decode_result(step_results[i + 1]) for i in range(len(statements))]


# ---------------------------------------------------------------------------
_db: Database | None = None
_lock = threading.Lock()


def get_database() -> Database:
    global _db
    if _db is None:
        with _lock:
            if _db is None:
                _db = (
                    TursoDatabase(settings.turso_url, settings.turso_token)
                    if settings.use_turso
                    else SQLiteDatabase(settings.local_db_path)
                )
    return _db
