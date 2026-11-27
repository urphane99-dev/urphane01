"""Projets (riz, poulets, épicerie…) et cycles de production."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from ..database import Database
from ..deps import get_db, projet_ou_404
from ..models import CycleIn, ProjectIn

router = APIRouter(tags=["Projets"])


# --------------------------------------------------------------------- projets
@router.get("/projects")
def lister_projets(db: Database = Depends(get_db)):
    return db.query("SELECT * FROM projects ORDER BY actif DESC, id")


@router.post("/projects", status_code=201)
def creer_projet(data: ProjectIn, db: Database = Depends(get_db)):
    res = db.execute(
        "INSERT INTO projects (nom, type, emoji, unite, description, actif) VALUES (?,?,?,?,?,?)",
        (data.nom, data.type, data.emoji, data.unite, data.description, int(data.actif)),
    )
    return projet_ou_404(db, res.last_id)  # type: ignore[arg-type]


@router.get("/projects/{project_id}")
def lire_projet(project_id: int, db: Database = Depends(get_db)):
    return projet_ou_404(db, project_id)


@router.put("/projects/{project_id}")
def modifier_projet(project_id: int, data: ProjectIn, db: Database = Depends(get_db)):
    projet_ou_404(db, project_id)
    db.execute(
        "UPDATE projects SET nom=?, type=?, emoji=?, unite=?, description=?, actif=? WHERE id=?",
        (data.nom, data.type, data.emoji, data.unite, data.description, int(data.actif), project_id),
    )
    return projet_ou_404(db, project_id)


@router.delete("/projects/{project_id}", status_code=204)
def supprimer_projet(project_id: int, db: Database = Depends(get_db)):
    projet_ou_404(db, project_id)
    # Suppression explicite (ne dépend pas de PRAGMA foreign_keys), en une transaction.
    db.batch(
        [
            ("DELETE FROM sales WHERE project_id = ?", (project_id,)),
            ("DELETE FROM charges WHERE project_id = ?", (project_id,)),
            ("DELETE FROM cycles WHERE project_id = ?", (project_id,)),
            ("DELETE FROM projects WHERE id = ?", (project_id,)),
        ]
    )


# ---------------------------------------------------------------------- cycles
@router.get("/projects/{project_id}/cycles")
def lister_cycles(project_id: int, db: Database = Depends(get_db)):
    projet_ou_404(db, project_id)
    return db.query("SELECT * FROM cycles WHERE project_id = ? ORDER BY date_debut DESC, id DESC", (project_id,))


@router.post("/projects/{project_id}/cycles", status_code=201)
def creer_cycle(project_id: int, data: CycleIn, db: Database = Depends(get_db)):
    projet_ou_404(db, project_id)
    if data.date_fin and data.date_fin < data.date_debut:
        raise HTTPException(422, "La date de fin précède la date de début")
    res = db.execute(
        "INSERT INTO cycles (project_id, nom, date_debut, date_fin, statut, note) VALUES (?,?,?,?,?,?)",
        (
            project_id,
            data.nom,
            data.date_debut.isoformat(),
            data.date_fin.isoformat() if data.date_fin else None,
            data.statut,
            data.note,
        ),
    )
    return db.query_one("SELECT * FROM cycles WHERE id = ?", (res.last_id,))


@router.put("/cycles/{cycle_id}")
def modifier_cycle(cycle_id: int, data: CycleIn, db: Database = Depends(get_db)):
    if not db.query_one("SELECT id FROM cycles WHERE id = ?", (cycle_id,)):
        raise HTTPException(404, "Cycle introuvable")
    if data.date_fin and data.date_fin < data.date_debut:
        raise HTTPException(422, "La date de fin précède la date de début")
    db.execute(
        "UPDATE cycles SET nom=?, date_debut=?, date_fin=?, statut=?, note=? WHERE id=?",
        (
            data.nom,
            data.date_debut.isoformat(),
            data.date_fin.isoformat() if data.date_fin else None,
            data.statut,
            data.note,
            cycle_id,
        ),
    )
    return db.query_one("SELECT * FROM cycles WHERE id = ?", (cycle_id,))


@router.delete("/cycles/{cycle_id}", status_code=204)
def supprimer_cycle(cycle_id: int, db: Database = Depends(get_db)):
    if not db.query_one("SELECT id FROM cycles WHERE id = ?", (cycle_id,)):
        raise HTTPException(404, "Cycle introuvable")
    db.batch(
        [
            ("UPDATE sales SET cycle_id = NULL WHERE cycle_id = ?", (cycle_id,)),
            ("UPDATE charges SET cycle_id = NULL WHERE cycle_id = ?", (cycle_id,)),
            ("DELETE FROM cycles WHERE id = ?", (cycle_id,)),
        ]
    )
