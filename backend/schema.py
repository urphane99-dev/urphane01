"""Schéma SQLite/Turso.

Modèle :
  projects ──< cycles            (cycles de production : saison de riz, bande de poulets…)
  projects ──< sales             (carnet de ventes : date, quantité, prix unitaire)
  projects ──< charges           (type_charge = 'variable' | 'fixe_directe')
  charges.project_id IS NULL     (type_charge = 'commune' → charges partagées du ménage :
                                  loyer, électricité, eau…)

Toute ligne peut être une estimation (est_estimation = 1) lorsque l'utilisateur n'a pas
de chiffre exact.
"""
from __future__ import annotations

import threading

from .database import Database

DDL: list[str] = [
    """
    CREATE TABLE IF NOT EXISTS projects (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        nom         TEXT NOT NULL,
        type        TEXT NOT NULL DEFAULT 'autre',      -- riz | poulet | epicerie | autre
        emoji       TEXT NOT NULL DEFAULT '📦',
        unite       TEXT NOT NULL DEFAULT 'unité',      -- kg, poulet, article…
        description TEXT,
        actif       INTEGER NOT NULL DEFAULT 1,
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS cycles (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id  INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        nom         TEXT NOT NULL,
        date_debut  TEXT NOT NULL,
        date_fin    TEXT,
        statut      TEXT NOT NULL DEFAULT 'en_cours',   -- en_cours | termine
        note        TEXT,
        created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS sales (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id     INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
        cycle_id       INTEGER REFERENCES cycles(id) ON DELETE SET NULL,
        date_vente     TEXT NOT NULL,
        libelle        TEXT,
        quantite       REAL NOT NULL CHECK (quantite >= 0),
        prix_unitaire  REAL NOT NULL CHECK (prix_unitaire >= 0),
        est_estimation INTEGER NOT NULL DEFAULT 0,
        note           TEXT,
        created_at     TEXT NOT NULL DEFAULT (datetime('now'))
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS charges (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id     INTEGER REFERENCES projects(id) ON DELETE CASCADE,
        cycle_id       INTEGER REFERENCES cycles(id) ON DELETE SET NULL,
        type_charge    TEXT NOT NULL CHECK (type_charge IN ('variable', 'fixe_directe', 'commune')),
        date_charge    TEXT NOT NULL,
        libelle        TEXT NOT NULL,
        montant        REAL NOT NULL CHECK (montant >= 0),
        est_estimation INTEGER NOT NULL DEFAULT 0,
        note           TEXT,
        created_at     TEXT NOT NULL DEFAULT (datetime('now')),
        CHECK (
            (type_charge = 'commune' AND project_id IS NULL) OR
            (type_charge <> 'commune' AND project_id IS NOT NULL)
        )
    )
    """,
    "CREATE INDEX IF NOT EXISTS idx_cycles_project ON cycles(project_id)",
    "CREATE INDEX IF NOT EXISTS idx_sales_project_date ON sales(project_id, date_vente)",
    "CREATE INDEX IF NOT EXISTS idx_charges_project_date ON charges(project_id, date_charge)",
    "CREATE INDEX IF NOT EXISTS idx_charges_type ON charges(type_charge)",
]

_ready = False
_lock = threading.Lock()


def ensure_schema(db: Database) -> None:
    """Crée les tables au premier appel (idempotent, une fois par instance)."""
    global _ready
    if _ready:
        return
    with _lock:
        if not _ready:
            db.batch([(stmt, ()) for stmt in DDL])
            _ready = True
