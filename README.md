# Viabilité du ménage malgache 🌾🐔🛒

Analyse de viabilité de plusieurs activités d'un ménage (riz, poulets, épicerie…).

## Structure

```
api/index.py            Point d'entrée Vercel (ASGI) -> backend.main:app
backend/
  main.py               Application FastAPI (+ CORS, /api/health, /api/docs)
  config.py             Variables d'environnement
  database.py           Turso (HTTP) ou SQLite local – même interface
  schema.py             Tables : projects, cycles, sales, charges (+ index)
  models.py             Validation Pydantic
  calculs.py            MCV, marge propre, résultat ménage, verdicts, plans chiffrés
  services.py           Chargement des données + orchestration des calculs
  export.py             Export Excel (openpyxl)
  seed.py               Données de démonstration
  routers/              projects (projets, cycles) · entries (ventes, charges) · analysis
src/                    Frontend (React/Next.js) – étape suivante
vercel.toml             Routage /api/* -> FastAPI
requirements.txt        Dépendances Python
```

## Modèle de données

- `projects` : un projet = une activité (unité de vente : kg, poulet, article…)
- `cycles` : cycles de production d'un projet (saison de riz, bande de poulets)
- `sales` : carnet de ventes (date, quantité, prix unitaire, `est_estimation`)
- `charges` : `type_charge` = `variable` | `fixe_directe` (liées à un projet)
  ou `commune` (`project_id` NULL : loyer, électricité… partagées par le ménage)

## Calculs

- MCV = CA − charges variables
- Marge propre = MCV − charges fixes directes
- Résultat du ménage = Σ marges propres − charges communes
- 🟢 marge propre ≥ 10 % du CA · 🟡 entre 0 et 10 % · 🔴 négative

## API (préfixe `/api`)

| Méthode | Route | Rôle |
|---|---|---|
| GET/POST | `/projects` | lister / créer |
| GET/PUT/DELETE | `/projects/{id}` | lire / modifier / supprimer |
| GET/POST | `/projects/{id}/cycles` · PUT/DELETE `/cycles/{id}` | cycles |
| GET/POST | `/projects/{id}/sales` · PUT/DELETE `/sales/{id}` | ventes |
| GET/POST | `/projects/{id}/charges` · PUT/DELETE `/charges/{id}` | charges de projet |
| GET/POST | `/household/charges` · PUT/DELETE `/household/charges/{id}` | charges communes |
| GET | `/analysis?date_debut&date_fin` | résultat ménage + projets |
| GET | `/projects/{id}/analysis?cycle_id=` | analyse d'un projet |
| GET | `/export/xlsx` | export Excel |
| POST | `/demo` | charge un exemple si la base est vide |
| GET | `/health` | santé |

Documentation interactive : `/api/docs`.

## Lancer en local

```bash
pip install -r requirements.txt
uvicorn backend.main:app --reload --port 8000     # API (SQLite local)
npm install && npm run dev                          # Frontend (proxy /api -> :8000)
```

## Déployer sur Vercel avec Turso

1. `turso db create menage` puis récupérer l'URL et un token.
2. Variables Vercel : `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`.
3. Déployer : `vercel.toml` route `/api/*` vers `api/index.py`.
   (Les tables sont créées automatiquement au premier appel.)
