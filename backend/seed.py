"""Données de démonstration : un ménage avec riz, poulets et épicerie."""
from __future__ import annotations

from .database import Database


def charger_demo(db: Database) -> dict:
    stmts: list[tuple[str, tuple]] = []
    ids: dict[str, int] = {}
    for cle, nom, typ, emoji, unite in [
        ("riz", "Riz (rizière)", "riz", "🌾", "kg"),
        ("poulet", "Poulets de chair", "poulet", "🐔", "poulet"),
        ("epicerie", "Épicerie (tranombarotra)", "epicerie", "🛒", "article"),
    ]:
        res = db.execute(
            "INSERT INTO projects (nom, type, emoji, unite) VALUES (?,?,?,?)", (nom, typ, emoji, unite)
        )
        ids[cle] = res.last_id  # type: ignore[assignment]

    cyc = {}
    for cle, nom, debut in [
        ("riz", "Saison 2025-2026", "2025-10-01"),
        ("poulet", "Bande n°1 (50 poussins)", "2025-11-01"),
    ]:
        r = db.execute(
            "INSERT INTO cycles (project_id, nom, date_debut) VALUES (?,?,?)", (ids[cle], nom, debut)
        )
        cyc[cle] = r.last_id

    vente = "INSERT INTO sales (project_id, cycle_id, date_vente, libelle, quantite, prix_unitaire, est_estimation) VALUES (?,?,?,?,?,?,?)"
    charge = "INSERT INTO charges (project_id, cycle_id, type_charge, date_charge, libelle, montant, est_estimation) VALUES (?,?,?,?,?,?,?)"

    # Riz : rentable
    stmts += [
        (vente, (ids["riz"], cyc["riz"], "2026-03-20", "Récolte vendue au marché", 250, 2400, 0)),
        (vente, (ids["riz"], cyc["riz"], "2026-04-10", "Reste de récolte (estimation)", 150, 2400, 1)),
        (charge, (ids["riz"], cyc["riz"], "variable", "2025-10-15", "Semences", 120000, 0)),
        (charge, (ids["riz"], cyc["riz"], "variable", "2025-12-05", "Engrais", 150000, 0)),
        (charge, (ids["riz"], cyc["riz"], "variable", "2026-02-10", "Main-d'œuvre repiquage/récolte", 200000, 1)),
        (charge, (ids["riz"], cyc["riz"], "fixe_directe", "2025-10-01", "Location de la parcelle", 100000, 1)),
    ]
    # Poulets : à améliorer
    stmts += [
        (vente, (ids["poulet"], cyc["poulet"], "2025-12-20", "Vente aux voisins", 20, 16000, 0)),
        (vente, (ids["poulet"], cyc["poulet"], "2025-12-28", "Vente fêtes de fin d'année", 30, 16000, 0)),
        (charge, (ids["poulet"], cyc["poulet"], "variable", "2025-11-01", "Poussins (50)", 125000, 0)),
        (charge, (ids["poulet"], cyc["poulet"], "variable", "2025-11-15", "Aliment", 450000, 0)),
        (charge, (ids["poulet"], cyc["poulet"], "variable", "2025-11-20", "Vaccins et médicaments", 40000, 0)),
        (charge, (ids["poulet"], cyc["poulet"], "fixe_directe", "2025-10-25", "Construction du poulailler", 120000, 0)),
    ]
    # Épicerie : déficitaire
    stmts += [
        (vente, (ids["epicerie"], None, "2026-01-31", "Ventes de janvier", 260, 1500, 0)),
        (vente, (ids["epicerie"], None, "2026-02-28", "Ventes de février (estimation)", 240, 1500, 1)),
        (charge, (ids["epicerie"], None, "variable", "2026-01-05", "Achat de marchandises", 330000, 0)),
        (charge, (ids["epicerie"], None, "variable", "2026-02-05", "Achat de marchandises", 290000, 0)),
        (charge, (ids["epicerie"], None, "fixe_directe", "2026-01-01", "Étagères et comptoir", 100000, 0)),
        (charge, (ids["epicerie"], None, "fixe_directe", "2026-01-01", "Licence / taxe commune", 50000, 1)),
    ]
    # Charges communes du ménage
    commune = "INSERT INTO charges (project_id, cycle_id, type_charge, date_charge, libelle, montant, est_estimation) VALUES (NULL, NULL, 'commune', ?,?,?,?)"
    stmts += [
        (commune, ("2026-01-01", "Loyer (6 mois)", 120000, 0)),
        (commune, ("2026-01-01", "Électricité / Jirama (6 mois)", 60000, 1)),
    ]
    db.batch(stmts)
    return {"projets_crees": len(ids)}
