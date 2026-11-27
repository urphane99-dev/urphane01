"""Calculs de viabilité (fonctions pures, sans accès base de données).

Définitions (montants en Ariary, Ar) :
  Chiffre d'affaires (CA)         = Σ quantité × prix unitaire
  Marge sur Coût Variable (MCV)   = CA − charges variables
  Marge propre                    = MCV − charges fixes directes
  Résultat du ménage              = Σ marges propres − charges communes

Verdict d'un projet :
  🔴 Déficitaire  : marge propre < 0
  🟡 À améliorer  : 0 ≤ marge propre < taux_cible × CA
  🟢 Rentable     : marge propre ≥ taux_cible × CA
  ⚪ Sans données : rien de saisi
"""
from __future__ import annotations

import math
from typing import Any

STATUTS = {
    "rentable": ("🟢", "Rentable"),
    "a_ameliorer": ("🟡", "À améliorer"),
    "deficitaire": ("🔴", "Déficitaire"),
    "sans_donnees": ("⚪", "Pas encore de données"),
}


# ---------------------------------------------------------------------------
# Utilitaires
# ---------------------------------------------------------------------------
def ar(x: float) -> int:
    """Arrondi à l'Ariary entier (arrondi commercial)."""
    return int(math.floor(x + 0.5)) if x >= 0 else -int(math.floor(-x + 0.5))


def fmt_ar(x: float) -> str:
    """12345 -> '12 345 Ar' (espace insécable fine, usage français)."""
    return f"{ar(x):,}".replace(",", "\u202f") + " Ar"


def fmt_qte(x: float) -> str:
    if abs(x - round(x)) < 1e-9:
        return f"{int(round(x)):,}".replace(",", "\u202f")
    return f"{x:,.1f}".replace(",", "\u202f").replace(".", ",")


_INVARIABLES = {"kg", "g", "l", "m", "cl", "sac", "sacs"}


def unite_texte(n: float, unite: str) -> str:
    """'12 poulets', '1 poulet', '40 kg'. Pluriel simple en français."""
    u = (unite or "unité").strip()
    if n > 1 and u.lower() not in _INVARIABLES and not u.lower().endswith(("s", "x")):
        u = u + "s"
    return f"{fmt_qte(n)} {u}"


def _statut(marge_propre: float, ca: float, taux_cible: float, a_des_donnees: bool) -> str:
    if not a_des_donnees:
        return "sans_donnees"
    if marge_propre < 0:
        return "deficitaire"
    if ca <= 0:
        return "sans_donnees"
    if marge_propre < taux_cible * ca - 1e-9:
        return "a_ameliorer"
    return "rentable"


# ---------------------------------------------------------------------------
# Projet
# ---------------------------------------------------------------------------
def analyser_projet(
    projet: dict[str, Any],
    ventes: list[dict[str, Any]],
    charges: list[dict[str, Any]],
    taux_cible: float = 0.10,
) -> dict[str, Any]:
    quantite = sum(float(v["quantite"]) for v in ventes)
    ca = sum(float(v["quantite"]) * float(v["prix_unitaire"]) for v in ventes)
    cv = sum(float(c["montant"]) for c in charges if c["type_charge"] == "variable")
    fixes = sum(float(c["montant"]) for c in charges if c["type_charge"] == "fixe_directe")

    mcv = ca - cv
    marge_propre = mcv - fixes

    prix_moyen = ca / quantite if quantite > 0 else 0.0
    cout_var_unit = cv / quantite if quantite > 0 else 0.0
    marge_unit = prix_moyen - cout_var_unit
    point_mort = fixes / marge_unit if marge_unit > 0 else None

    # Part des montants saisis « à l'estime »
    total_saisi = ca + cv + fixes
    estime = sum(
        float(v["quantite"]) * float(v["prix_unitaire"]) for v in ventes if v.get("est_estimation")
    ) + sum(float(c["montant"]) for c in charges if c.get("est_estimation"))
    part_estimee = estime / total_saisi if total_saisi > 0 else 0.0

    a_des_donnees = bool(ventes or charges)
    statut = _statut(marge_propre, ca, taux_cible, a_des_donnees)
    emoji, libelle = STATUTS[statut]

    res: dict[str, Any] = {
        "projet": {
            "id": projet["id"],
            "nom": projet["nom"],
            "type": projet.get("type"),
            "emoji": projet.get("emoji"),
            "unite": projet.get("unite"),
        },
        "nb_ventes": len(ventes),
        "nb_charges": len(charges),
        "quantite_vendue": quantite,
        "chiffre_affaires": ar(ca),
        "prix_moyen": ar(prix_moyen),
        "charges_variables": ar(cv),
        "mcv": ar(mcv),
        "taux_mcv": (mcv / ca) if ca > 0 else None,
        "cout_variable_unitaire": ar(cout_var_unit),
        "marge_unitaire": ar(marge_unit),
        "charges_fixes_directes": ar(fixes),
        "marge_propre": ar(marge_propre),
        "taux_marge_propre": (marge_propre / ca) if ca > 0 else None,
        "point_mort_quantite": None if point_mort is None else math.ceil(point_mort - 1e-9),
        "statut": statut,
        "emoji_statut": emoji,
        "libelle_statut": libelle,
        "part_estimee": part_estimee,
        "plan": None,
        # valeurs brutes (non arrondies) utiles aux plans
        "_marge_unit": marge_unit,
    }
    res["plan"] = plan_projet(res, charges, taux_cible)
    return res


def plan_projet(a: dict[str, Any], charges: list[dict[str, Any]], taux_cible: float) -> dict[str, Any] | None:
    """Plan d'amélioration chiffré pour un projet 🟡 ou 🔴."""
    statut = a["statut"]
    if statut not in ("deficitaire", "a_ameliorer"):
        return None

    unite = a["projet"]["unite"] or "unité"
    q = a["quantite_vendue"]
    ca = float(a["chiffre_affaires"])
    mp = float(a["marge_propre"])
    fixes = float(a["charges_fixes_directes"])
    prix = float(a["prix_moyen"])
    mu = a["_marge_unit"]

    # Objectif : équilibre pour un projet 🔴, marge cible pour un projet 🟡
    taux_obj = 0.0 if statut == "deficitaire" else taux_cible
    objectif = taux_obj * ca
    manque = max(0.0, objectif - mp)
    but = "atteindre l'équilibre" if statut == "deficitaire" else f"atteindre une marge de {int(taux_cible * 100)} % du chiffre d'affaires"

    messages: list[str] = []
    leviers: list[dict[str, Any]] = []

    if q > 0 and mu <= 0:
        messages.append(
            f"Chaque {unite} est vendu(e) à perte : le coût variable ({fmt_ar(a['cout_variable_unitaire'])}) "
            f"dépasse le prix moyen ({fmt_ar(prix)})."
        )

    resume = f"Il manque {fmt_ar(manque)} pour {but}."
    messages.insert(0, resume)

    # Levier 1 : vendre davantage
    unites_sup: int | None = None
    if q > 0:
        denom = mu - taux_obj * prix
        if denom > 1e-9:
            q_requis = fixes / denom
            unites_sup = max(1, math.ceil(q_requis - q - 1e-9))
            messages.append(
                f"Vendre {unite_texte(unites_sup, unite)} de plus "
                f"(soit {unite_texte(math.ceil(q_requis), unite)} au total au lieu de {unite_texte(q, unite)})."
            )
            leviers.append({"type": "volume", "valeur": unites_sup, "message": messages[-1]})
        else:
            messages.append(
                f"Vendre plus ne suffit pas : la marge par {unite} est trop faible. "
                "Il faut d'abord augmenter le prix ou baisser les coûts."
            )

        # Levier 2 : augmenter le prix
        dp = manque / (q * (1 - taux_obj))
        messages.append(
            f"Ou augmenter le prix de {fmt_ar(math.ceil(dp))} par {unite} "
            f"(de {fmt_ar(prix)} à {fmt_ar(prix + math.ceil(dp))})."
        )
        leviers.append({"type": "prix", "valeur": math.ceil(dp), "message": messages[-1]})
    else:
        messages.append("Aucune vente enregistrée : saisissez vos ventes (même estimées) pour obtenir un plan précis.")

    # Levier 3 : réduire les charges
    plus_grosse = max(
        (c for c in charges if c["type_charge"] in ("fixe_directe", "variable")),
        key=lambda c: float(c["montant"]),
        default=None,
    )
    msg = f"Ou réduire les charges de {fmt_ar(manque)}"
    if plus_grosse:
        msg += f" (la plus lourde : « {plus_grosse['libelle']} », {fmt_ar(float(plus_grosse['montant']))})"
    messages.append(msg + ".")
    leviers.append({"type": "charges", "valeur": ar(manque), "message": messages[-1]})

    return {
        "objectif": "equilibre" if statut == "deficitaire" else "marge_cible",
        "manque": ar(manque),
        "unites_supplementaires": unites_sup,
        "resume": resume,
        "messages": messages,
        "leviers": leviers,
    }


# ---------------------------------------------------------------------------
# Ménage
# ---------------------------------------------------------------------------
def analyser_menage(
    analyses: list[dict[str, Any]],
    charges_communes: list[dict[str, Any]],
    taux_cible: float = 0.10,
) -> dict[str, Any]:
    somme_marges = sum(a["marge_propre"] for a in analyses)
    ca_total = sum(a["chiffre_affaires"] for a in analyses)
    communes = sum(float(c["montant"]) for c in charges_communes)
    estime_communes = sum(float(c["montant"]) for c in charges_communes if c.get("est_estimation"))
    resultat = somme_marges - communes

    a_des_donnees = bool(charges_communes) or any(a["statut"] != "sans_donnees" for a in analyses)
    statut = _statut(resultat, ca_total, taux_cible, a_des_donnees)
    emoji, libelle = STATUTS[statut]

    # Répartition indicative des charges communes au prorata du CA
    repartition = []
    for a in analyses:
        part = (a["chiffre_affaires"] / ca_total) if ca_total > 0 else 0.0
        repartition.append(
            {
                "project_id": a["projet"]["id"],
                "nom": a["projet"]["nom"],
                "part_ca": part,
                "charges_communes_imputees": ar(communes * part),
                "marge_apres_communes": ar(a["marge_propre"] - communes * part),
            }
        )

    plan = None
    if statut in ("deficitaire", "a_ameliorer"):
        objectif = 0.0 if statut == "deficitaire" else taux_cible * ca_total
        manque = max(0.0, objectif - resultat)
        but = "équilibrer le budget du ménage" if statut == "deficitaire" else "atteindre une marge confortable"
        resume = f"Il manque {fmt_ar(manque)} pour {but}."
        messages = [resume]

        candidats = [a for a in analyses if a["_marge_unit"] > 0 and a["quantite_vendue"] > 0]
        if candidats:
            best = max(candidats, key=lambda a: a["_marge_unit"])
            n = max(1, math.ceil(manque / best["_marge_unit"]))
            messages.append(
                f"Par exemple : vendre {unite_texte(n, best['projet']['unite'])} de plus "
                f"en « {best['projet']['nom']} » (marge de {fmt_ar(best['marge_unitaire'])} par unité)."
            )
        if communes > 0:
            messages.append(
                f"Ou réduire les charges communes de {fmt_ar(manque)} (actuellement {fmt_ar(communes)} au total)."
            )
        pertes = [a for a in analyses if a["statut"] == "deficitaire"]
        if pertes:
            total_perte = sum(-a["marge_propre"] for a in pertes)
            noms = ", ".join(a["projet"]["nom"] for a in pertes)
            messages.append(
                f"Redresser les projets déficitaires ({noms}) ferait gagner {fmt_ar(total_perte)}."
            )
        plan = {"manque": ar(manque), "resume": resume, "messages": messages}

    return {
        "somme_marges_propres": ar(somme_marges),
        "chiffre_affaires_total": ar(ca_total),
        "charges_communes": ar(communes),
        "resultat_menage": ar(resultat),
        "taux_resultat": (resultat / ca_total) if ca_total > 0 else None,
        "statut": statut,
        "emoji_statut": emoji,
        "libelle_statut": libelle,
        "part_estimee_communes": (estime_communes / communes) if communes > 0 else 0.0,
        "repartition_communes": repartition,
        "plan": plan,
    }


def nettoyer(a: dict[str, Any]) -> dict[str, Any]:
    """Retire les clés internes (préfixe `_`) avant envoi au client."""
    return {k: v for k, v in a.items() if not k.startswith("_")}
