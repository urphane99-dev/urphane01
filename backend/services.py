"""Chargement des données + orchestration des calculs."""
from __future__ import annotations

from datetime import date
from typing import Any

from .calculs import analyser_menage, analyser_projet, nettoyer
from .config import settings
from .database import Database


def collecter(
    db: Database,
    date_debut: date | None = None,
    date_fin: date | None = None,
    project_id: int | None = None,
    cycle_id: int | None = None,
) -> dict[str, Any]:
    """Lit projets, ventes et charges (filtrés par période / cycle)."""
    pw, pp = ["actif = 1"], []
    if project_id is not None:
        pw, pp = ["id = ?"], [project_id]
    projets = db.query(f"SELECT * FROM projects WHERE {' AND '.join(pw)} ORDER BY id", pp)

    def filtre(col_date: str, alias_projet: bool = True) -> tuple[str, list]:
        where, params = ["1=1"], []
        if date_debut:
            where.append(f"{col_date} >= ?")
            params.append(date_debut.isoformat())
        if date_fin:
            where.append(f"{col_date} <= ?")
            params.append(date_fin.isoformat())
        if project_id is not None and alias_projet:
            where.append("project_id = ?")
            params.append(project_id)
        if cycle_id is not None:
            where.append("cycle_id = ?")
            params.append(cycle_id)
        return " AND ".join(where), params

    w, p = filtre("date_vente")
    ventes = db.query(f"SELECT * FROM sales WHERE {w} ORDER BY date_vente, id", p)
    w, p = filtre("date_charge")
    charges = db.query(
        f"SELECT * FROM charges WHERE type_charge <> 'commune' AND {w} ORDER BY date_charge, id", p
    )

    # Charges communes : jamais liées à un projet/cycle, seulement à la période.
    communes: list[dict] = []
    if project_id is None and cycle_id is None:
        w, p = ["1=1"], []
        if date_debut:
            w.append("date_charge >= ?")
            p.append(date_debut.isoformat())
        if date_fin:
            w.append("date_charge <= ?")
            p.append(date_fin.isoformat())
        communes = db.query(
            f"SELECT * FROM charges WHERE type_charge = 'commune' AND {' AND '.join(w)} ORDER BY date_charge, id",
            p,
        )

    ids = {pr["id"] for pr in projets}
    return {
        "projets": projets,
        "ventes": [v for v in ventes if v["project_id"] in ids],
        "charges": [c for c in charges if c["project_id"] in ids],
        "communes": communes,
        "periode": {
            "date_debut": date_debut.isoformat() if date_debut else None,
            "date_fin": date_fin.isoformat() if date_fin else None,
        },
    }


def analyser(raw: dict[str, Any]) -> dict[str, Any]:
    taux = settings.taux_marge_cible
    analyses = []
    for pr in raw["projets"]:
        v = [x for x in raw["ventes"] if x["project_id"] == pr["id"]]
        c = [x for x in raw["charges"] if x["project_id"] == pr["id"]]
        analyses.append(analyser_projet(pr, v, c, taux))
    menage = analyser_menage(analyses, raw["communes"], taux)
    return {
        "periode": raw["periode"],
        "taux_marge_cible": taux,
        "menage": menage,
        "projets": [nettoyer(a) for a in analyses],
    }
