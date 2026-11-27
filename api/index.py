"""Point d'entrée Vercel (fonction Python / ASGI).

Vercel détecte la variable `app` (ASGI). Le routage /api/* → cette fonction
est défini dans vercel.toml.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from backend.main import app  # noqa: E402,F401
