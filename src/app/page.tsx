export default function Home() {
  const routes = [
    ["GET", "/api/health", "Santé de l'API et de la base"],
    ["POST", "/api/demo", "Charger l'exemple riz / poulets / épicerie"],
    ["GET", "/api/analysis", "Résultat du ménage + verdict de chaque projet"],
    ["GET", "/api/export/xlsx", "Export Excel"],
    ["GET", "/api/docs", "Documentation interactive (Swagger)"],
  ];
  return (
    <main className="mx-auto max-w-xl p-5">
      <h1 className="text-2xl font-bold">🌾🐔🛒 Viabilité du ménage</h1>
      <p className="mt-2 text-sm text-gray-600">
        Le backend FastAPI (Python) est prêt : projets, cycles, ventes, charges
        communes, MCV, marge propre, verdicts et export Excel. L&apos;interface
        React « carnet » est la prochaine étape.
      </p>
      <ul className="mt-5 space-y-2">
        {routes.map(([m, p, d]) => (
          <li key={p} className="rounded-xl border p-3 text-sm">
            <span className="mr-2 rounded bg-green-100 px-2 py-0.5 font-mono text-xs text-green-800">
              {m}
            </span>
            <code>{p}</code>
            <div className="mt-1 text-gray-500">{d}</div>
          </li>
        ))}
      </ul>
    </main>
  );
}
