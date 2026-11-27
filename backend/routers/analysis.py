"""Analyse de viabilité, export Excel et données de démonstration."""
from __future__ import annotations

from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, Response

from ..database import Database
from ..deps import get_db, projet_ou_404
from ..export import construire_xlsx
from ..seed import charger_demo
from ..services import analyser, collecter

router = APIRouter(tags=["Analyse"])


@router.get("/analysis")
def analyse_globale(
    date_debut: date | None = None, date_fin: date | None = None, db: Database = Depends(get_db)
):
    """Résultat du ménage + analyse de chaque projet."""
    return analyser(collecter(db, date_debut, date_fin))


@router.get("/projects/{project_id}/analysis")
def analyse_projet(
    project_id: int,
    date_debut: date | None = None,
    date_fin: date | None = None,
    cycle_id: int | None = None,
    db: Database = Depends(get_db),
):
    """MCV, charges fixes directes, marge propre, verdict et plan d'un projet (option : un cycle)."""
    projet_ou_404(db, project_id)
    res = analyser(collecter(db, date_debut, date_fin, project_id, cycle_id))
    return {"periode": res["periode"], "taux_marge_cible": res["taux_marge_cible"], **res["projets"][0]}


@router.get("/export/xlsx")
def exporter_excel(
    date_debut: date | None = None, date_fin: date | None = None, db: Database = Depends(get_db)
):
    raw = collecter(db, date_debut, date_fin)
    contenu = construire_xlsx(raw, analyser(raw))
    nom = f"viabilite-menage-{datetime.now():%Y%m%d}.xlsx"
    return Response(
        content=contenu,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{nom}"'},
    )


@router.post("/demo", status_code=201)
def donnees_demo(db: Database = Depends(get_db)):
    """Charge un exemple (riz, poulets, épicerie) si la base est vide."""
    if db.query_one("SELECT id FROM projects LIMIT 1"):
        raise HTTPException(409, "La base contient déjà des projets")
    return charger_demo(db)
