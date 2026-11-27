"""Dépendances FastAPI communes."""
from __future__ import annotations

from fastapi import HTTPException

from .database import Database, get_database
from .schema import ensure_schema


def get_db() -> Database:
    db = get_database()
    ensure_schema(db)
    return db


def projet_ou_404(db: Database, project_id: int) -> dict:
    row = db.query_one("SELECT * FROM projects WHERE id = ?", (project_id,))
    if not row:
        raise HTTPException(404, "Projet introuvable")
    return row


def verifier_cycle(db: Database, cycle_id: int | None, project_id: int) -> None:
    if cycle_id is None:
        return
    row = db.query_one("SELECT id FROM cycles WHERE id = ? AND project_id = ?", (cycle_id, project_id))
    if not row:
        raise HTTPException(422, "Ce cycle n'appartient pas à ce projet")
