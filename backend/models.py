"""Schémas Pydantic (validation des entrées)."""
from __future__ import annotations

from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator

TypeProjet = Literal["riz", "poulet", "epicerie", "autre"]


class ProjectIn(BaseModel):
    nom: str = Field(min_length=1, max_length=80)
    type: TypeProjet = "autre"
    emoji: str = Field(default="📦", max_length=8)
    unite: str = Field(default="unité", min_length=1, max_length=30)
    description: str | None = Field(default=None, max_length=500)
    actif: bool = True

    @field_validator("nom", "unite")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Ce champ ne peut pas être vide")
        return v


class CycleIn(BaseModel):
    nom: str = Field(min_length=1, max_length=80)
    date_debut: date
    date_fin: date | None = None
    statut: Literal["en_cours", "termine"] = "en_cours"
    note: str | None = Field(default=None, max_length=500)


class SaleIn(BaseModel):
    date_vente: date
    quantite: float = Field(ge=0, le=1e9)
    prix_unitaire: float = Field(ge=0, le=1e12)
    libelle: str | None = Field(default=None, max_length=120)
    cycle_id: int | None = None
    est_estimation: bool = False
    note: str | None = Field(default=None, max_length=500)


class ChargeIn(BaseModel):
    """Charge d'un projet (variable ou fixe directe)."""

    type_charge: Literal["variable", "fixe_directe"]
    date_charge: date
    libelle: str = Field(min_length=1, max_length=120)
    montant: float = Field(ge=0, le=1e12)
    cycle_id: int | None = None
    est_estimation: bool = False
    note: str | None = Field(default=None, max_length=500)


class CommonChargeIn(BaseModel):
    """Charge commune du ménage (loyer, électricité…)."""

    date_charge: date
    libelle: str = Field(min_length=1, max_length=120)
    montant: float = Field(ge=0, le=1e12)
    est_estimation: bool = False
    note: str | None = Field(default=None, max_length=500)
