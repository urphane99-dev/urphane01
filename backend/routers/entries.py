"""Carnets : ventes, charges de projet et charges communes du ménage."""
from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query

from ..database import Database
from ..deps import get_db, projet_ou_404, verifier_cycle
from ..models import ChargeIn, CommonChargeIn, SaleIn

router = APIRouter(tags=["Carnets"])


def _periode(col: str, debut: date | None, fin: date | None, where: list[str], params: list) -> None:
    if debut:
        where.append(f"{col} >= ?")
        params.append(debut.isoformat())
    if fin:
        where.append(f"{col} <= ?")
        params.append(fin.isoformat())


# ---------------------------------------------------------------------- ventes
@router.get("/projects/{project_id}/sales")
def lister_ventes(
    project_id: int,
    date_debut: date | None = None,
    date_fin: date | None = None,
    cycle_id: int | None = None,
    db: Database = Depends(get_db),
):
    projet_ou_404(db, project_id)
    where, params = ["project_id = ?"], [project_id]
    _periode("date_vente", date_debut, date_fin, where, params)
    if cycle_id is not None:
        where.append("cycle_id = ?")
        params.append(cycle_id)
    rows = db.query(
        f"SELECT *, quantite * prix_unitaire AS total FROM sales WHERE {' AND '.join(where)} "
        "ORDER BY date_vente DESC, id DESC",
        params,
    )
    return rows


@router.post("/projects/{project_id}/sales", status_code=201)
def ajouter_vente(project_id: int, data: SaleIn, db: Database = Depends(get_db)):
    projet_ou_404(db, project_id)
    verifier_cycle(db, data.cycle_id, project_id)
    res = db.execute(
        "INSERT INTO sales (project_id, cycle_id, date_vente, libelle, quantite, prix_unitaire, est_estimation, note) "
        "VALUES (?,?,?,?,?,?,?,?)",
        (
            project_id,
            data.cycle_id,
            data.date_vente.isoformat(),
            data.libelle,
            data.quantite,
            data.prix_unitaire,
            int(data.est_estimation),
            data.note,
        ),
    )
    return db.query_one("SELECT *, quantite * prix_unitaire AS total FROM sales WHERE id = ?", (res.last_id,))


@router.put("/sales/{sale_id}")
def modifier_vente(sale_id: int, data: SaleIn, db: Database = Depends(get_db)):
    row = db.query_one("SELECT * FROM sales WHERE id = ?", (sale_id,))
    if not row:
        raise HTTPException(404, "Vente introuvable")
    verifier_cycle(db, data.cycle_id, row["project_id"])
    db.execute(
        "UPDATE sales SET cycle_id=?, date_vente=?, libelle=?, quantite=?, prix_unitaire=?, est_estimation=?, note=? "
        "WHERE id=?",
        (
            data.cycle_id,
            data.date_vente.isoformat(),
            data.libelle,
            data.quantite,
            data.prix_unitaire,
            int(data.est_estimation),
            data.note,
            sale_id,
        ),
    )
    return db.query_one("SELECT *, quantite * prix_unitaire AS total FROM sales WHERE id = ?", (sale_id,))


@router.delete("/sales/{sale_id}", status_code=204)
def supprimer_vente(sale_id: int, db: Database = Depends(get_db)):
    if not db.query_one("SELECT id FROM sales WHERE id = ?", (sale_id,)):
        raise HTTPException(404, "Vente introuvable")
    db.execute("DELETE FROM sales WHERE id = ?", (sale_id,))


# --------------------------------------------------------------------- charges
@router.get("/projects/{project_id}/charges")
def lister_charges(
    project_id: int,
    type_charge: str | None = Query(default=None, pattern="^(variable|fixe_directe)$"),
    date_debut: date | None = None,
    date_fin: date | None = None,
    cycle_id: int | None = None,
    db: Database = Depends(get_db),
):
    projet_ou_404(db, project_id)
    where, params = ["project_id = ?"], [project_id]
    if type_charge:
        where.append("type_charge = ?")
        params.append(type_charge)
    _periode("date_charge", date_debut, date_fin, where, params)
    if cycle_id is not None:
        where.append("cycle_id = ?")
        params.append(cycle_id)
    return db.query(
        f"SELECT * FROM charges WHERE {' AND '.join(where)} ORDER BY date_charge DESC, id DESC", params
    )


@router.post("/projects/{project_id}/charges", status_code=201)
def ajouter_charge(project_id: int, data: ChargeIn, db: Database = Depends(get_db)):
    projet_ou_404(db, project_id)
    verifier_cycle(db, data.cycle_id, project_id)
    res = db.execute(
        "INSERT INTO charges (project_id, cycle_id, type_charge, date_charge, libelle, montant, est_estimation, note) "
        "VALUES (?,?,?,?,?,?,?,?)",
        (
            project_id,
            data.cycle_id,
            data.type_charge,
            data.date_charge.isoformat(),
            data.libelle,
            data.montant,
            int(data.est_estimation),
            data.note,
        ),
    )
    return db.query_one("SELECT * FROM charges WHERE id = ?", (res.last_id,))


@router.put("/charges/{charge_id}")
def modifier_charge(charge_id: int, data: ChargeIn, db: Database = Depends(get_db)):
    row = db.query_one("SELECT * FROM charges WHERE id = ? AND type_charge <> 'commune'", (charge_id,))
    if not row:
        raise HTTPException(404, "Charge introuvable")
    verifier_cycle(db, data.cycle_id, row["project_id"])
    db.execute(
        "UPDATE charges SET cycle_id=?, type_charge=?, date_charge=?, libelle=?, montant=?, est_estimation=?, note=? "
        "WHERE id=?",
        (
            data.cycle_id,
            data.type_charge,
            data.date_charge.isoformat(),
            data.libelle,
            data.montant,
            int(data.est_estimation),
            data.note,
            charge_id,
        ),
    )
    return db.query_one("SELECT * FROM charges WHERE id = ?", (charge_id,))


@router.delete("/charges/{charge_id}", status_code=204)
def supprimer_charge(charge_id: int, db: Database = Depends(get_db)):
    if not db.query_one("SELECT id FROM charges WHERE id = ?", (charge_id,)):
        raise HTTPException(404, "Charge introuvable")
    db.execute("DELETE FROM charges WHERE id = ?", (charge_id,))


# ------------------------------------------------------------ charges communes
@router.get("/household/charges")
def lister_charges_communes(
    date_debut: date | None = None, date_fin: date | None = None, db: Database = Depends(get_db)
):
    where, params = ["type_charge = 'commune'"], []
    _periode("date_charge", date_debut, date_fin, where, params)
    return db.query(
        f"SELECT * FROM charges WHERE {' AND '.join(where)} ORDER BY date_charge DESC, id DESC", params
    )


@router.post("/household/charges", status_code=201)
def ajouter_charge_commune(data: CommonChargeIn, db: Database = Depends(get_db)):
    res = db.execute(
        "INSERT INTO charges (project_id, cycle_id, type_charge, date_charge, libelle, montant, est_estimation, note) "
        "VALUES (NULL, NULL, 'commune', ?,?,?,?,?)",
        (data.date_charge.isoformat(), data.libelle, data.montant, int(data.est_estimation), data.note),
    )
    return db.query_one("SELECT * FROM charges WHERE id = ?", (res.last_id,))


@router.put("/household/charges/{charge_id}")
def modifier_charge_commune(charge_id: int, data: CommonChargeIn, db: Database = Depends(get_db)):
    if not db.query_one("SELECT id FROM charges WHERE id = ? AND type_charge = 'commune'", (charge_id,)):
        raise HTTPException(404, "Charge commune introuvable")
    db.execute(
        "UPDATE charges SET date_charge=?, libelle=?, montant=?, est_estimation=?, note=? WHERE id=?",
        (data.date_charge.isoformat(), data.libelle, data.montant, int(data.est_estimation), data.note, charge_id),
    )
    return db.query_one("SELECT * FROM charges WHERE id = ?", (charge_id,))


@router.delete("/household/charges/{charge_id}", status_code=204)
def supprimer_charge_commune(charge_id: int, db: Database = Depends(get_db)):
    if not db.query_one("SELECT id FROM charges WHERE id = ? AND type_charge = 'commune'", (charge_id,)):
        raise HTTPException(404, "Charge commune introuvable")
    db.execute("DELETE FROM charges WHERE id = ?", (charge_id,))
