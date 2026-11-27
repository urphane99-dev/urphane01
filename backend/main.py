"""Application FastAPI.

Lancement local :  uvicorn backend.main:app --reload --port 8000
Sur Vercel :       api/index.py ré-exporte `app` (voir vercel.toml).
"""
from __future__ import annotations

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import Database
from .deps import get_db
from .routers import analysis, entries, projects

app = FastAPI(
    title="Viabilité du ménage – API",
    description="Multi-projets, charges communes, cycles de production, MCV et marge propre.",
    version="1.0.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

app.include_router(projects.router, prefix="/api")
app.include_router(entries.router, prefix="/api")
app.include_router(analysis.router, prefix="/api")


@app.get("/api/health", tags=["Système"])
def health(db: Database = Depends(get_db)):
    db.query("SELECT 1 AS ok")
    return {"ok": True, "base": "turso" if settings.use_turso else "sqlite-local"}
