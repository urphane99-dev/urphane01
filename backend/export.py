"""Export Excel (.xlsx) des résultats."""
from __future__ import annotations

import io
from typing import Any

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

from .calculs import STATUTS

AR_FMT = '#,##0 "Ar";[Red]-#,##0 "Ar"'
PCT_FMT = "0.0%"
HEADER_FILL = PatternFill("solid", fgColor="1F6F43")
HEADER_FONT = Font(bold=True, color="FFFFFF")
STATUT_FILL = {
    "rentable": "C6EFCE",
    "a_ameliorer": "FFEB9C",
    "deficitaire": "FFC7CE",
    "sans_donnees": "EDEDED",
}


def _header(ws, row: int, titres: list[str]) -> None:
    for i, t in enumerate(titres, start=1):
        c = ws.cell(row=row, column=i, value=t)
        c.fill, c.font = HEADER_FILL, HEADER_FONT
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)


def _largeurs(ws, largeurs: list[int]) -> None:
    for i, w in enumerate(largeurs, start=1):
        ws.column_dimensions[get_column_letter(i)].width = w


def construire_xlsx(raw: dict[str, Any], analyse: dict[str, Any]) -> bytes:
    wb = Workbook()
    menage = analyse["menage"]
    periode = analyse["periode"]

    # ------------------------------------------------------------- Synthèse
    ws = wb.active
    ws.title = "Synthèse"
    ws["A1"] = "Analyse de viabilité du ménage"
    ws["A1"].font = Font(bold=True, size=14)
    debut = periode["date_debut"] or "début"
    fin = periode["date_fin"] or "aujourd'hui"
    ws["A2"] = f"Période : {debut} → {fin}"
    lignes = [
        ("Somme des marges propres", menage["somme_marges_propres"], AR_FMT),
        ("Charges communes du ménage", menage["charges_communes"], AR_FMT),
        ("RÉSULTAT DU MÉNAGE", menage["resultat_menage"], AR_FMT),
        ("Chiffre d'affaires total", menage["chiffre_affaires_total"], AR_FMT),
        ("Verdict", f"{menage['emoji_statut']} {menage['libelle_statut']}", None),
    ]
    for i, (lab, val, fmt) in enumerate(lignes, start=4):
        ws.cell(row=i, column=1, value=lab).font = Font(bold=True)
        c = ws.cell(row=i, column=2, value=val)
        if fmt:
            c.number_format = fmt
    ws["B6"].font = Font(bold=True, size=12)
    ws["B6"].fill = PatternFill("solid", fgColor=STATUT_FILL[menage["statut"]])
    if menage["plan"]:
        ws.cell(row=10, column=1, value="Plan d'amélioration").font = Font(bold=True)
        for i, m in enumerate(menage["plan"]["messages"], start=11):
            ws.cell(row=i, column=1, value="• " + m)
    _largeurs(ws, [38, 28])

    # -------------------------------------------------------------- Projets
    ws = wb.create_sheet("Projets")
    cols = [
        "Projet", "Quantité vendue", "Chiffre d'affaires", "Charges variables", "MCV",
        "Charges fixes directes", "Marge propre", "Marge propre / CA", "Point mort (qté)",
        "Part estimée", "Verdict", "Plan d'amélioration",
    ]
    _header(ws, 1, cols)
    for r, a in enumerate(analyse["projets"], start=2):
        p = a["projet"]
        valeurs = [
            f"{p['emoji']} {p['nom']}", a["quantite_vendue"], a["chiffre_affaires"], a["charges_variables"],
            a["mcv"], a["charges_fixes_directes"], a["marge_propre"], a["taux_marge_propre"],
            a["point_mort_quantite"], a["part_estimee"], f"{a['emoji_statut']} {a['libelle_statut']}",
            "\n".join(a["plan"]["messages"]) if a["plan"] else "",
        ]
        for c, v in enumerate(valeurs, start=1):
            cell = ws.cell(row=r, column=c, value=v)
            if c in (3, 4, 5, 6, 7):
                cell.number_format = AR_FMT
            elif c in (8, 10):
                cell.number_format = PCT_FMT
            elif c == 12:
                cell.alignment = Alignment(wrap_text=True, vertical="top")
        ws.cell(row=r, column=11).fill = PatternFill("solid", fgColor=STATUT_FILL[a["statut"]])
    # Ligne de total
    n = len(analyse["projets"])
    if n:
        t = n + 2
        ws.cell(row=t, column=1, value="TOTAL").font = Font(bold=True)
        for c in (3, 4, 5, 6, 7):
            L = get_column_letter(c)
            cell = ws.cell(row=t, column=c, value=f"=SUM({L}2:{L}{t - 1})")
            cell.number_format, cell.font = AR_FMT, Font(bold=True)
        ws.cell(row=t + 1, column=1, value="− Charges communes").font = Font(bold=True)
        cc = ws.cell(row=t + 1, column=7, value=menage["charges_communes"])
        cc.number_format = AR_FMT
        ws.cell(row=t + 2, column=1, value="= RÉSULTAT DU MÉNAGE").font = Font(bold=True)
        rr = ws.cell(row=t + 2, column=7, value=f"=G{t}-G{t + 1}")
        rr.number_format, rr.font = AR_FMT, Font(bold=True)
    ws.freeze_panes = "B2"
    _largeurs(ws, [26, 14, 18, 18, 16, 18, 16, 14, 14, 12, 18, 70])

    noms = {p["id"]: f"{p['emoji']} {p['nom']}" for p in raw["projets"]}

    # --------------------------------------------------------------- Ventes
    ws = wb.create_sheet("Ventes")
    _header(ws, 1, ["Date", "Projet", "Libellé", "Quantité", "Prix unitaire", "Total", "Estimation ?", "Note"])
    for r, v in enumerate(raw["ventes"], start=2):
        ws.append([
            v["date_vente"], noms.get(v["project_id"]), v["libelle"], v["quantite"], v["prix_unitaire"],
            None, "Oui" if v["est_estimation"] else "Non", v["note"],
        ])
        ws.cell(row=r, column=6, value=f"=D{r}*E{r}")
        for c in (5, 6):
            ws.cell(row=r, column=c).number_format = AR_FMT
    ws.freeze_panes = "A2"
    _largeurs(ws, [12, 24, 28, 12, 16, 16, 13, 30])

    # -------------------------------------------------------------- Charges
    ws = wb.create_sheet("Charges")
    _header(ws, 1, ["Date", "Portée", "Type", "Libellé", "Montant", "Estimation ?", "Note"])
    libelles = {"variable": "Variable", "fixe_directe": "Fixe directe", "commune": "Commune (ménage)"}
    toutes = sorted(raw["charges"] + raw["communes"], key=lambda c: (c["date_charge"], c["id"]))
    for r, c in enumerate(toutes, start=2):
        ws.append([
            c["date_charge"],
            noms.get(c["project_id"], "🏠 Ménage"),
            libelles[c["type_charge"]],
            c["libelle"],
            c["montant"],
            "Oui" if c["est_estimation"] else "Non",
            c["note"],
        ])
        ws.cell(row=r, column=5).number_format = AR_FMT
    ws.freeze_panes = "A2"
    _largeurs(ws, [12, 24, 18, 30, 16, 13, 30])

    # ------------------------------------------------------------ Légende
    ws = wb.create_sheet("Légende")
    for i, (cle, (emo, lib)) in enumerate(STATUTS.items(), start=1):
        ws.cell(row=i, column=1, value=f"{emo} {lib}")
        ws.cell(row=i, column=1).fill = PatternFill("solid", fgColor=STATUT_FILL[cle])
    ws.cell(row=6, column=1, value="MCV = Chiffre d'affaires − charges variables")
    ws.cell(row=7, column=1, value="Marge propre = MCV − charges fixes directes")
    ws.cell(row=8, column=1, value="Résultat du ménage = Σ marges propres − charges communes")
    _largeurs(ws, [70])

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
