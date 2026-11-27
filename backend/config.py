"""Configuration lue depuis les variables d'environnement."""
from __future__ import annotations

import os


class Settings:
    # --- Turso (SQLite distant) ---------------------------------------------
    # Exemple : libsql://mon-menage-monuser.turso.io
    turso_url: str = os.getenv("TURSO_DATABASE_URL", "").strip()
    turso_token: str = os.getenv("TURSO_AUTH_TOKEN", "").strip()

    # --- Repli local (développement) ----------------------------------------
    # Sur Vercel seul /tmp est inscriptible (données non persistantes !).
    local_db_path: str = os.getenv("LOCAL_DB_PATH") or (
        "/tmp/menage.db" if os.getenv("VERCEL") else "data/menage.db"
    )

    # --- Règles métier -------------------------------------------------------
    # Un projet est 🟢 si sa marge propre >= taux_marge_cible * chiffre d'affaires
    taux_marge_cible: float = float(os.getenv("TAUX_MARGE_CIBLE", "0.10"))

    cors_origins: list[str] = [
        o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",") if o.strip()
    ]

    @property
    def use_turso(self) -> bool:
        return bool(self.turso_url)


settings = Settings()
