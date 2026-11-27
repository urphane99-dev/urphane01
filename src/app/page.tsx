"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Sprout,
  Bird,
  Store,
  Briefcase,
  Download,
  RefreshCw,
  PlusCircle,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Calculator,
  Layers,
  Trash2,
  FileSpreadsheet,
  Info,
  Sparkles,
} from "lucide-react";

// ============================================================================
// TYPES & INTERFACES (Compatibles FastAPI Python snake_case & Next.js camelCase)
// ============================================================================

export type VerdictType = "rentable" | "a_ameliorer" | "deficitaire";

export interface NormalizedProject {
  id: number | string;
  name: string;
  category: string;
  revenue: number; // Chiffre d'Affaires (CA)
  variableCosts: number; // Charges Variables (CV)
  fixedCosts: number; // Charges Fixes Directes (CF)
  totalCosts: number; // Total des charges
  mcv: number; // Marge sur Coûts Variables (CA - CV)
  mcvRate: number; // Taux de MCV (%)
  margePropre: number; // Marge Propre (MCV - CF)
  margePropreRate: number; // Taux de Marge Propre (%)
  seuilRentabilite: number; // Seuil de rentabilité
  verdict: "Rentable" | "À améliorer" | "Déficitaire";
  verdictCode: VerdictType;
  badge: "🟢 Rentable" | "🟡 À améliorer" | "🔴 Déficitaire";
  recommendation: string;
  notes: string;
}

export interface GlobalMetrics {
  totalRevenue: number;
  totalVariableCosts: number;
  totalFixedCosts: number;
  totalCosts: number;
  totalMcv: number;
  globalMcvRate: number;
  totalMargePropre: number;
  globalMargePropreRate: number;
  projectCount: number;
  rentableCount: number;
  aAmeliorerCount: number;
  deficitaireCount: number;
  globalBadge: "🟢 Rentable" | "🟡 À améliorer" | "🔴 Déficitaire";
}

// ============================================================================
// FONCTIONS UTILITAIRES DE CALCUL ET DE NORMALISATION (FASTAPI / NEXT.JS)
// ============================================================================

function computeVerdictFromMetrics(
  margePropre: number,
  margePropreRate: number,
  rawVerdict?: string
): {
  verdict: "Rentable" | "À améliorer" | "Déficitaire";
  verdictCode: VerdictType;
  badge: "🟢 Rentable" | "🟡 À améliorer" | "🔴 Déficitaire";
  recommendation: string;
} {
  const lower = (rawVerdict || "").toLowerCase();

  if (
    lower.includes("rentable") &&
    !lower.includes("pas") &&
    !lower.includes("non")
  ) {
    return {
      verdict: "Rentable",
      verdictCode: "rentable",
      badge: "🟢 Rentable",
      recommendation:
        "Excellente maîtrise des coûts. La MCV absorbe largement les charges fixes directes.",
    };
  }
  if (
    lower.includes("améliorer") ||
    lower.includes("ameliorer") ||
    lower.includes("fragile") ||
    lower.includes("moyen")
  ) {
    return {
      verdict: "À améliorer",
      verdictCode: "a_ameliorer",
      badge: "🟡 À améliorer",
      recommendation:
        "Équilibre fragile. Optimisez le coût des intrants ou réduisez les charges fixes.",
    };
  }
  if (
    lower.includes("déficitaire") ||
    lower.includes("deficitaire") ||
    lower.includes("perte")
  ) {
    return {
      verdict: "Déficitaire",
      verdictCode: "deficitaire",
      badge: "🔴 Déficitaire",
      recommendation:
        "Marge propre négative. La MCV ne suffit pas à couvrir les charges fixes directes.",
    };
  }

  // Calcul automatique si le verdict n'est pas fourni
  if (margePropre > 0 && margePropreRate >= 15) {
    return {
      verdict: "Rentable",
      verdictCode: "rentable",
      badge: "🟢 Rentable",
      recommendation:
        "Excellente maîtrise des coûts. La MCV absorbe largement les charges fixes directes.",
    };
  } else if (margePropre >= 0) {
    return {
      verdict: "À améliorer",
      verdictCode: "a_ameliorer",
      badge: "🟡 À améliorer",
      recommendation:
        "Rentabilité modérée (< 15%). Optimisez les achats variables ou ajustez vos prix.",
    };
  } else {
    return {
      verdict: "Déficitaire",
      verdictCode: "deficitaire",
      badge: "🔴 Déficitaire",
      recommendation:
        "Marge propre négative. Réduisez les charges de structure ou augmentez le volume.",
    };
  }
}

// Normalise n'importe quelle réponse JSON issue d'un backend Python FastAPI ou Next.js
function normalizeProjectItem(
  raw: Record<string, unknown>,
  index: number
): NormalizedProject {
  const name = String(
    raw.name ?? raw.nom ?? raw.projet ?? raw.project_name ?? `Projet #${index + 1}`
  );
  const category = String(
    raw.category ??
      raw.categorie ??
      raw.secteur ??
      (name.toLowerCase().includes("riz")
        ? "Agriculture"
        : name.toLowerCase().includes("poulet")
        ? "Élevage"
        : name.toLowerCase().includes("épicerie") ||
          name.toLowerCase().includes("epicerie")
        ? "Commerce"
        : "Activité")
  );

  const revenue = Number(
    raw.revenue ??
      raw.chiffre_affaires ??
      raw.ca ??
      raw.ventes ??
      raw.produits ??
      0
  );
  const variableCosts = Number(
    raw.variableCosts ??
      raw.charges_variables ??
      raw.couts_variables ??
      raw.cv ??
      0
  );
  const fixedCosts = Number(
    raw.fixedCosts ??
      raw.charges_fixes ??
      raw.couts_fixes ??
      raw.cf ??
      raw.charges_directes ??
      0
  );

  // Si le backend renvoie directement "charges" totales sans distinction CV/CF
  const fallbackTotalCharges = Number(
    raw.totalCosts ?? raw.charges ?? raw.total_charges ?? 0
  );

  const effectiveVariableCosts =
    variableCosts > 0
      ? variableCosts
      : fixedCosts === 0 && fallbackTotalCharges > 0
      ? Math.round(fallbackTotalCharges * 0.65)
      : 0;

  const effectiveFixedCosts =
    fixedCosts > 0
      ? fixedCosts
      : variableCosts === 0 && fallbackTotalCharges > 0
      ? fallbackTotalCharges - effectiveVariableCosts
      : 0;

  const totalCosts = effectiveVariableCosts + effectiveFixedCosts;

  const mcv =
    raw.mcv !== undefined
      ? Number(raw.mcv)
      : revenue - effectiveVariableCosts;

  const mcvRate =
    raw.mcvRate !== undefined
      ? Number(raw.mcvRate)
      : raw.taux_mcv !== undefined
      ? Number(raw.taux_mcv)
      : revenue > 0
      ? Number(((mcv / revenue) * 100).toFixed(1))
      : 0;

  const margePropre =
    raw.margePropre !== undefined
      ? Number(raw.margePropre)
      : raw.marge_propre !== undefined
      ? Number(raw.marge_propre)
      : raw.marge !== undefined
      ? Number(raw.marge)
      : mcv - effectiveFixedCosts;

  const margePropreRate =
    raw.margePropreRate !== undefined
      ? Number(raw.margePropreRate)
      : raw.taux_marge_propre !== undefined
      ? Number(raw.taux_marge_propre)
      : revenue > 0
      ? Number(((margePropre / revenue) * 100).toFixed(1))
      : 0;

  const seuilRentabilite =
    raw.seuilRentabilite !== undefined
      ? Number(raw.seuilRentabilite)
      : raw.seuil_rentabilite !== undefined
      ? Number(raw.seuil_rentabilite)
      : mcv > 0 && revenue > 0
      ? Math.round(effectiveFixedCosts / (mcv / revenue))
      : 0;

  const rawVerdictStr = String(raw.verdict ?? raw.badge ?? raw.statut ?? "");
  const verdictInfo = computeVerdictFromMetrics(
    margePropre,
    margePropreRate,
    rawVerdictStr
  );

  return {
    id: (raw.id as number | string) ?? index + 1,
    name,
    category,
    revenue,
    variableCosts: effectiveVariableCosts,
    fixedCosts: effectiveFixedCosts,
    totalCosts,
    mcv,
    mcvRate,
    margePropre,
    margePropreRate,
    seuilRentabilite,
    verdict: verdictInfo.verdict,
    verdictCode: verdictInfo.verdictCode,
    badge: verdictInfo.badge,
    recommendation: String(raw.recommendation ?? verdictInfo.recommendation),
    notes: String(raw.notes ?? raw.description ?? ""),
  };
}

function summarizePortfolio(projects: NormalizedProject[]): GlobalMetrics {
  const totalRevenue = projects.reduce((sum, p) => sum + p.revenue, 0);
  const totalVariableCosts = projects.reduce(
    (sum, p) => sum + p.variableCosts,
    0
  );
  const totalFixedCosts = projects.reduce((sum, p) => sum + p.fixedCosts, 0);
  const totalCosts = totalVariableCosts + totalFixedCosts;
  const totalMcv = projects.reduce((sum, p) => sum + p.mcv, 0);
  const globalMcvRate =
    totalRevenue > 0 ? Number(((totalMcv / totalRevenue) * 100).toFixed(1)) : 0;
  const totalMargePropre = projects.reduce((sum, p) => sum + p.margePropre, 0);
  const globalMargePropreRate =
    totalRevenue > 0
      ? Number(((totalMargePropre / totalRevenue) * 100).toFixed(1))
      : 0;

  const rentableCount = projects.filter(
    (p) => p.verdictCode === "rentable"
  ).length;
  const aAmeliorerCount = projects.filter(
    (p) => p.verdictCode === "a_ameliorer"
  ).length;
  const deficitaireCount = projects.filter(
    (p) => p.verdictCode === "deficitaire"
  ).length;

  let globalBadge: "🟢 Rentable" | "🟡 À améliorer" | "🔴 Déficitaire" =
    "🟡 À améliorer";
  if (totalMargePropre > 0 && globalMargePropreRate >= 12) {
    globalBadge = "🟢 Rentable";
  } else if (totalMargePropre < 0) {
    globalBadge = "🔴 Déficitaire";
  }

  return {
    totalRevenue,
    totalVariableCosts,
    totalFixedCosts,
    totalCosts,
    totalMcv,
    globalMcvRate,
    totalMargePropre,
    globalMargePropreRate,
    projectCount: projects.length,
    rentableCount,
    aAmeliorerCount,
    deficitaireCount,
    globalBadge,
  };
}

// ============================================================================
// COMPOSANT PRINCIPAL : TABLEAU DE BORD DE VIABILITÉ (MOBILE-FIRST)
// ============================================================================

export default function ViabiliteDashboardPage() {
  // Base URL de l'API (vide = routes relatives /api/demo, /api/analysis, /api/export/xlsx)
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "";

  const [projects, setProjects] = useState<NormalizedProject[]>([]);
  const [isLoadingAnalysis, setIsLoadingAnalysis] = useState<boolean>(true);
  const [isLoadingDemo, setIsLoadingDemo] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isSubmittingForm, setIsSubmittingForm] = useState<boolean>(false);

  // Filtre par verdict & Devise d'affichage
  const [activeFilter, setActiveFilter] = useState<"all" | VerdictType>("all");
  const [currency, setCurrency] = useState<"EUR" | "FCFA">("EUR");

  // Messages de notification (Toast)
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);

  // État du formulaire "Ajouter un projet et ses charges"
  const [formName, setFormName] = useState<string>("");
  const [formCategory, setFormCategory] = useState<string>("Agriculture");
  const [formRevenue, setFormRevenue] = useState<string>("");
  const [formVariableCosts, setFormVariableCosts] = useState<string>("");
  const [formFixedCosts, setFormFixedCosts] = useState<string>("");
  const [formNotes, setFormNotes] = useState<string>("");

  const showToast = useCallback(
    (type: "success" | "error" | "info", message: string) => {
      setFeedback({ type, message });
      const timer = setTimeout(() => {
        setFeedback((prev) => (prev?.message === message ? null : prev));
      }, 4500);
      return () => clearTimeout(timer);
    },
    []
  );

  // Formatage monétaire français (ex: 4 500 € ou 4 500 FCFA)
  const formatMoney = useCallback(
    (amount: number, showPlusSign = false) => {
      const prefix = showPlusSign && amount > 0 ? "+" : "";
      const formatted = new Intl.NumberFormat("fr-FR", {
        maximumFractionDigits: 0,
      }).format(Math.round(amount));
      return `${prefix}${formatted} ${currency === "EUR" ? "€" : "FCFA"}`;
    },
    [currency]
  );

  // --------------------------------------------------------------------------
  // 1. APPEL GET /api/analysis : Récupère les calculs de viabilité
  // --------------------------------------------------------------------------
  const fetchAnalysis = useCallback(async () => {
    setIsLoadingAnalysis(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/analysis`, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error(`Erreur HTTP ${response.status}`);
      }

      const data = await response.json();

      // Supporte un tableau direct [...] ou un objet { projects: [...] } / { results: [...] }
      const rawList: Array<Record<string, unknown>> = Array.isArray(data)
        ? data
        : Array.isArray(data?.projects)
        ? data.projects
        : Array.isArray(data?.results)
        ? data.results
        : Array.isArray(data?.data)
        ? data.data
        : [];

      const normalized = rawList.map((item, idx) =>
        normalizeProjectItem(item, idx)
      );
      setProjects(normalized);
    } catch (error) {
      console.error("Erreur lors de l'appel GET /api/analysis :", error);
      showToast(
        "error",
        "Impossible de récupérer l'analyse depuis /api/analysis."
      );
    } finally {
      setIsLoadingAnalysis(false);
    }
  }, [apiBaseUrl, showToast]);

  useEffect(() => {
    fetchAnalysis();
  }, [fetchAnalysis]);

  // --------------------------------------------------------------------------
  // 2. APPEL POST /api/demo : Charge les données de test (Riz, Poulet, Épicerie)
  // --------------------------------------------------------------------------
  const handleLoadDemo = async () => {
    setIsLoadingDemo(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/demo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      if (!response.ok) {
        throw new Error(`Erreur HTTP ${response.status}`);
      }

      // Rafraîchit immédiatement l'analyse via GET /api/analysis
      await fetchAnalysis();
      setActiveFilter("all");
      showToast(
        "success",
        "Données de démo (Riz, Poulet, Épicerie) chargées et analysées avec succès !"
      );
    } catch (error) {
      console.error("Erreur lors de l'appel POST /api/demo :", error);
      showToast(
        "error",
        "Échec du chargement des données de démonstration (/api/demo)."
      );
    } finally {
      setIsLoadingDemo(false);
    }
  };

  // --------------------------------------------------------------------------
  // 3. APPEL GET /api/export/xlsx : Télécharge le fichier Excel
  // --------------------------------------------------------------------------
  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const response = await fetch(`${apiBaseUrl}/api/export/xlsx`, {
        method: "GET",
      });

      if (!response.ok) {
        throw new Error(`Erreur HTTP ${response.status}`);
      }

      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      const dateStr = new Date().toISOString().slice(0, 10);
      link.download = `viabilite-projets-${dateStr}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);

      showToast(
        "success",
        "Le fichier Excel (.xlsx) a été généré et téléchargé."
      );
    } catch (error) {
      console.error("Erreur lors de l'export Excel /api/export/xlsx :", error);
      showToast(
        "error",
        "Impossible de télécharger le fichier Excel (/api/export/xlsx)."
      );
    } finally {
      setIsExporting(false);
    }
  };

  // --------------------------------------------------------------------------
  // 4. AJOUT D'UN PROJET ET DE SES CHARGES
  // --------------------------------------------------------------------------
  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formName.trim();
    if (!trimmedName) {
      showToast("error", "Veuillez saisir le nom du projet (ex: Maraîchage).");
      return;
    }

    const revenueNum = Number(formRevenue) || 0;
    const variableNum = Number(formVariableCosts) || 0;
    const fixedNum = Number(formFixedCosts) || 0;

    setIsSubmittingForm(true);

    // Payload compatible camelCase et snake_case (FastAPI Python)
    const payload = {
      name: trimmedName,
      nom: trimmedName,
      projet: trimmedName,
      category: formCategory,
      categorie: formCategory,
      revenue: revenueNum,
      chiffre_affaires: revenueNum,
      variableCosts: variableNum,
      charges_variables: variableNum,
      fixedCosts: fixedNum,
      charges_fixes: fixedNum,
      notes: formNotes.trim(),
    };

    try {
      const response = await fetch(`${apiBaseUrl}/api/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        await fetchAnalysis();
      } else {
        // Fallback optimiste local si le backend externe n'implémente pas POST /api/projects
        const optimisticItem = normalizeProjectItem(
          { ...payload, id: Date.now() },
          projects.length
        );
        setProjects((prev) => [...prev, optimisticItem]);
      }

      // Réinitialisation du formulaire
      setFormName("");
      setFormRevenue("");
      setFormVariableCosts("");
      setFormFixedCosts("");
      setFormNotes("");

      showToast(
        "success",
        `Projet « ${trimmedName} » ajouté et analysé avec succès.`
      );
    } catch {
      // Fallback local en cas de backend externe lecture seule
      const optimisticItem = normalizeProjectItem(
        { ...payload, id: Date.now() },
        projects.length
      );
      setProjects((prev) => [...prev, optimisticItem]);
      setFormName("");
      setFormRevenue("");
      setFormVariableCosts("");
      setFormFixedCosts("");
      setFormNotes("");
      showToast(
        "info",
        `Projet « ${trimmedName} » simulé localement dans le tableau de bord.`
      );
    } finally {
      setIsSubmittingForm(false);
    }
  };

  // Suppression d'un projet
  const handleDeleteProject = async (id: number | string, name: string) => {
    try {
      const response = await fetch(
        `${apiBaseUrl}/api/projects?id=${encodeURIComponent(String(id))}`,
        { method: "DELETE" }
      );
      if (response.ok) {
        await fetchAnalysis();
      } else {
        setProjects((prev) => prev.filter((p) => p.id !== id));
      }
      showToast("info", `Projet « ${name} » retiré de la liste.`);
    } catch {
      setProjects((prev) => prev.filter((p) => p.id !== id));
    }
  };

  // Remplissage rapide d'un modèle dans le formulaire
  const applyPreset = (preset: {
    name: string;
    category: string;
    revenue: number;
    variableCosts: number;
    fixedCosts: number;
    notes: string;
  }) => {
    setFormName(preset.name);
    setFormCategory(preset.category);
    setFormRevenue(String(preset.revenue));
    setFormVariableCosts(String(preset.variableCosts));
    setFormFixedCosts(String(preset.fixedCosts));
    setFormNotes(preset.notes);
  };

  // Calculs consolidés et prévisualisation en direct du formulaire
  const summary = useMemo(() => summarizePortfolio(projects), [projects]);

  const filteredProjects = useMemo(() => {
    if (activeFilter === "all") return projects;
    return projects.filter((p) => p.verdictCode === activeFilter);
  }, [projects, activeFilter]);

  const livePreview = useMemo(() => {
    const rev = Number(formRevenue) || 0;
    const cv = Number(formVariableCosts) || 0;
    const cf = Number(formFixedCosts) || 0;
    const mcv = rev - cv;
    const mcvRate = rev > 0 ? Number(((mcv / rev) * 100).toFixed(1)) : 0;
    const margePropre = mcv - cf;
    const margePropreRate =
      rev > 0 ? Number(((margePropre / rev) * 100).toFixed(1)) : 0;
    const v = computeVerdictFromMetrics(margePropre, margePropreRate);
    return {
      rev,
      cv,
      cf,
      mcv,
      mcvRate,
      margePropre,
      margePropreRate,
      ...v,
    };
  }, [formRevenue, formVariableCosts, formFixedCosts]);

  // Choix de l'icône selon le nom ou la catégorie du projet (Riz, Poulet, Épicerie...)
  const getProjectIcon = (name: string, category: string) => {
    const lowerName = name.toLowerCase();
    const lowerCat = category.toLowerCase();
    if (
      lowerName.includes("riz") ||
      lowerName.includes("maïs") ||
      lowerName.includes("maraîch") ||
      lowerCat.includes("agri")
    ) {
      return <Sprout className="h-5 w-5 text-[#1B5E3A]" />;
    }
    if (
      lowerName.includes("poulet") ||
      lowerName.includes("avic") ||
      lowerName.includes("bétail") ||
      lowerCat.includes("élevage") ||
      lowerCat.includes("elevage")
    ) {
      return <Bird className="h-5 w-5 text-[#D97724]" />;
    }
    if (
      lowerName.includes("épicerie") ||
      lowerName.includes("epicerie") ||
      lowerName.includes("boutique") ||
      lowerCat.includes("commerce")
    ) {
      return <Store className="h-5 w-5 text-[#14532D]" />;
    }
    return <Briefcase className="h-5 w-5 text-[#526058]" />;
  };

  // Styles de badges sémantiques (🟢 Rentable, 🟡 À améliorer, 🔴 Déficitaire)
  const getVerdictBadgeStyle = (code: VerdictType) => {
    switch (code) {
      case "rentable":
        return "bg-[#DCFCE7] text-[#14532D] border-[#86EFAC]";
      case "a_ameliorer":
        return "bg-[#FEF3C7] text-[#78350F] border-[#FDE68A]";
      case "deficitaire":
        return "bg-[#FEE2E2] text-[#7F1D1D] border-[#FCA5A5]";
    }
  };

  const getCardTopAccent = (code: VerdictType) => {
    switch (code) {
      case "rentable":
        return "border-t-4 border-t-[#16A34A]";
      case "a_ameliorer":
        return "border-t-4 border-t-[#D97706]";
      case "deficitaire":
        return "border-t-4 border-t-[#DC2626]";
    }
  };

  return (
    <div className="min-h-screen bg-[#F9F8F6] text-[#14241B] pb-16">
      {/* ================================================================== */}
      {/* 1. EN-TÊTE DE COMMANDE (STICKY MOBILE-FIRST HEADER)                */}
      {/* ================================================================== */}
      <header className="sticky top-0 z-30 border-b border-[#E2DFD7] bg-[#F9F8F6]/95 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-4 py-3.5 sm:px-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            {/* Marque & Statut */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1B5E3A] text-white shadow-sm">
                  <Sprout className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="font-heading text-lg font-bold tracking-tight text-[#14241B] sm:text-xl">
                      Terroir &amp; Marge
                    </h1>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#86EFAC] bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#14532D]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
                      API Active
                    </span>
                  </div>
                  <p className="text-xs text-[#526058]">
                    Calculs de viabilité : MCV, Charges, Marges Propres &amp; Verdicts
                  </p>
                </div>
              </div>

              {/* Sélecteur de devise rapide sur mobile */}
              <div className="flex items-center rounded-lg border border-[#E2DFD7] bg-[#F1EFEA] p-0.5 text-xs font-medium md:hidden">
                <button
                  type="button"
                  onClick={() => setCurrency("EUR")}
                  className={`rounded-md px-2 py-1 transition ${
                    currency === "EUR"
                      ? "bg-white text-[#14241B] shadow-xs"
                      : "text-[#526058]"
                  }`}
                >
                  €
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency("FCFA")}
                  className={`rounded-md px-2 py-1 transition ${
                    currency === "FCFA"
                      ? "bg-white text-[#14241B] shadow-xs"
                      : "text-[#526058]"
                  }`}
                >
                  FCFA
                </button>
              </div>
            </div>

            {/* Barre de boutons d'action principaux */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Sélecteur de devise Desktop */}
              <div className="hidden items-center rounded-lg border border-[#E2DFD7] bg-[#F1EFEA] p-0.5 text-xs font-medium md:flex">
                <button
                  type="button"
                  onClick={() => setCurrency("EUR")}
                  className={`rounded-md px-2.5 py-1.5 transition ${
                    currency === "EUR"
                      ? "bg-white font-semibold text-[#14241B] shadow-xs"
                      : "text-[#526058] hover:text-[#14241B]"
                  }`}
                >
                  € EUR
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency("FCFA")}
                  className={`rounded-md px-2.5 py-1.5 transition ${
                    currency === "FCFA"
                      ? "bg-white font-semibold text-[#14241B] shadow-xs"
                      : "text-[#526058] hover:text-[#14241B]"
                  }`}
                >
                  FCFA
                </button>
              </div>

              {/* Bouton 1 : Charger les données de démo (POST /api/demo) */}
              <button
                type="button"
                onClick={handleLoadDemo}
                disabled={isLoadingDemo}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#1B5E3A] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#14472C] active:scale-[0.99] disabled:opacity-60 sm:flex-initial cursor-pointer"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isLoadingDemo ? "animate-spin" : ""}`}
                />
                <span>
                  {isLoadingDemo
                    ? "Chargement..."
                    : "Charger les données de démo"}
                </span>
              </button>

              {/* Bouton 2 : Exporter en Excel (GET /api/export/xlsx) */}
              <button
                type="button"
                onClick={handleExportExcel}
                disabled={isExporting || projects.length === 0}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#D5D1C8] bg-white px-4 py-2.5 text-sm font-semibold text-[#14241B] shadow-xs transition hover:bg-[#F1EFEA] active:scale-[0.99] disabled:opacity-50 sm:flex-initial cursor-pointer"
              >
                <Download
                  className={`h-4 w-4 text-[#1B5E3A] ${
                    isExporting ? "animate-bounce" : ""
                  }`}
                />
                <span>
                  {isExporting ? "Export..." : "Exporter Excel (.xlsx)"}
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Notification Toast */}
      {feedback && (
        <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium shadow-xs ${
              feedback.type === "success"
                ? "border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]"
                : feedback.type === "error"
                ? "border-[#FCA5A5] bg-[#FEE2E2] text-[#7F1D1D]"
                : "border-[#FDE68A] bg-[#FEF3C7] text-[#78350F]"
            }`}
          >
            <div className="flex items-center gap-2.5">
              {feedback.type === "success" && (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              {feedback.type === "error" && (
                <XCircle className="h-4 w-4 shrink-0" />
              )}
              {feedback.type === "info" && (
                <Info className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="ml-4 text-xs underline opacity-75 hover:opacity-100"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* CONTENU PRINCIPAL                                                  */}
      {/* ================================================================== */}
      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6">
        {/* ---------------------------------------------------------------- */}
        {/* 2. BANDEAU DE SYNTHÈSE GLOBALE (3 CARTES KPI)                    */}
        {/* ---------------------------------------------------------------- */}
        <section aria-label="Synthèse globale du portefeuille" className="mb-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {/* KPI 1 : Marge Propre Consolidée */}
            <div className="rounded-xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#526058]">
                  Marge Propre Consolidée
                </span>
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    summary.totalMargePropre > 0 &&
                    summary.globalMargePropreRate >= 12
                      ? "border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]"
                      : summary.totalMargePropre >= 0
                      ? "border-[#FDE68A] bg-[#FEF3C7] text-[#78350F]"
                      : "border-[#FCA5A5] bg-[#FEE2E2] text-[#7F1D1D]"
                  }`}
                >
                  {summary.globalBadge}
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-2.5">
                <span
                  className={`font-mono-tabular text-2xl font-bold sm:text-3xl ${
                    summary.totalMargePropre > 0
                      ? "text-[#14532D]"
                      : summary.totalMargePropre < 0
                      ? "text-[#7F1D1D]"
                      : "text-[#14241B]"
                  }`}
                >
                  {formatMoney(summary.totalMargePropre, true)}
                </span>
                <span className="font-mono-tabular text-xs font-semibold text-[#526058]">
                  ({summary.globalMargePropreRate > 0 ? "+" : ""}
                  {summary.globalMargePropreRate}% du CA)
                </span>
              </div>
              <p className="mt-2 text-xs text-[#526058]">
                Résultat net après déduction des charges variables et fixes directes
              </p>
            </div>

            {/* KPI 2 : MCV Globale & Chiffre d'Affaires */}
            <div className="rounded-xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#526058]">
                  MCV Globale (Marge / CV)
                </span>
                <span className="font-mono-tabular rounded-md bg-[#F1EFEA] px-2 py-0.5 text-xs font-semibold text-[#14241B]">
                  Taux MCV : {summary.globalMcvRate}%
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="font-mono-tabular text-2xl font-bold text-[#14241B] sm:text-3xl">
                  {formatMoney(summary.totalMcv)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-[#526058]">
                <span>CA Total : {formatMoney(summary.totalRevenue)}</span>
                <span>Charges Totales : {formatMoney(summary.totalCosts)}</span>
              </div>
            </div>

            {/* KPI 3 : Répartition des Verdicts */}
            <div className="rounded-xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#526058]">
                  Diagnostic des Projets ({summary.projectCount})
                </span>
                <Layers className="h-4 w-4 text-[#526058]" />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <div className="rounded-lg border border-[#86EFAC] bg-[#DCFCE7]/60 px-2.5 py-2 text-center">
                  <div className="font-mono-tabular text-lg font-bold text-[#14532D]">
                    {summary.rentableCount}
                  </div>
                  <div className="text-[11px] font-medium text-[#14532D]">
                    🟢 Rentable
                  </div>
                </div>
                <div className="rounded-lg border border-[#FDE68A] bg-[#FEF3C7]/60 px-2.5 py-2 text-center">
                  <div className="font-mono-tabular text-lg font-bold text-[#78350F]">
                    {summary.aAmeliorerCount}
                  </div>
                  <div className="text-[11px] font-medium text-[#78350F]">
                    🟡 À améliorer
                  </div>
                </div>
                <div className="rounded-lg border border-[#FCA5A5] bg-[#FEE2E2]/60 px-2.5 py-2 text-center">
                  <div className="font-mono-tabular text-lg font-bold text-[#7F1D1D]">
                    {summary.deficitaireCount}
                  </div>
                  <div className="text-[11px] font-medium text-[#7F1D1D]">
                    🔴 Déficitaire
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------------- */}
        {/* 3. GRILLE PRINCIPALE : CARTES PROJETS (GAUCHE) + FORMULAIRE (DR) */}
        {/* ---------------------------------------------------------------- */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* ============================================================== */}
          {/* COLONNE GAUCHE (7 cols) : CARTES DE RÉSULTATS PAR PROJET       */}
          {/* ============================================================== */}
          <section className="lg:col-span-7" aria-label="Cartes de résultats">
            {/* Barre d'en-tête & Filtres par Verdict */}
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-heading text-lg font-bold text-[#14241B] sm:text-xl">
                  Cartes de Résultats par Activité
                </h2>
                <p className="text-xs text-[#526058]">
                  Analyse détaillée issue de{" "}
                  <code className="rounded bg-[#F1EFEA] px-1.5 py-0.5 font-mono text-[11px] text-[#1B5E3A]">
                    GET /api/analysis
                  </code>
                </p>
              </div>

              {/* Filtres rapides */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveFilter("all")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    activeFilter === "all"
                      ? "bg-[#14241B] text-white"
                      : "bg-[#F1EFEA] text-[#526058] hover:text-[#14241B]"
                  }`}
                >
                  Tous ({projects.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter("rentable")}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    activeFilter === "rentable"
                      ? "bg-[#14532D] text-white"
                      : "bg-[#DCFCE7] text-[#14532D] hover:bg-[#bbf7d0]"
                  }`}
                >
                  🟢 ({summary.rentableCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter("a_ameliorer")}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    activeFilter === "a_ameliorer"
                      ? "bg-[#78350F] text-white"
                      : "bg-[#FEF3C7] text-[#78350F] hover:bg-[#fde68a]"
                  }`}
                >
                  🟡 ({summary.aAmeliorerCount})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveFilter("deficitaire")}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    activeFilter === "deficitaire"
                      ? "bg-[#7F1D1D] text-white"
                      : "bg-[#FEE2E2] text-[#7F1D1D] hover:bg-[#fecaca]"
                  }`}
                >
                  🔴 ({summary.deficitaireCount})
                </button>
              </div>
            </div>

            {/* État de chargement */}
            {isLoadingAnalysis ? (
              <div className="space-y-4">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-56 animate-pulse rounded-xl border border-[#E2DFD7] bg-white p-6"
                  >
                    <div className="flex justify-between">
                      <div className="h-6 w-36 rounded bg-[#F1EFEA]" />
                      <div className="h-6 w-28 rounded-full bg-[#F1EFEA]" />
                    </div>
                    <div className="mt-6 h-10 w-44 rounded bg-[#F1EFEA]" />
                    <div className="mt-6 grid grid-cols-2 gap-4">
                      <div className="h-12 rounded bg-[#F1EFEA]" />
                      <div className="h-12 rounded bg-[#F1EFEA]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredProjects.length === 0 ? (
              /* État vide */
              <div className="rounded-xl border border-dashed border-[#D5D1C8] bg-white p-10 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F1EFEA] text-[#1B5E3A]">
                  <FileSpreadsheet className="h-6 w-6" />
                </div>
                <h3 className="mt-4 font-heading text-base font-bold text-[#14241B]">
                  Aucun projet à afficher
                </h3>
                <p className="mx-auto mt-1 max-w-md text-xs text-[#526058]">
                  Cliquez sur le bouton « Charger les données de démo » pour
                  importer les projets Riz, Poulet et Épicerie, ou ajoutez un
                  projet via le formulaire.
                </p>
                <button
                  type="button"
                  onClick={handleLoadDemo}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#1B5E3A] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#14472C] cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" />
                  Charger les données de démo (Riz, Poulet, Épicerie)
                </button>
              </div>
            ) : (
              /* Liste des Cartes de Projets (Riz, Poulet, Épicerie...) */
              <div className="space-y-4">
                {filteredProjects.map((project) => {
                  // Calcul des proportions pour la barre visuelle de répartition du CA
                  const cvPct =
                    project.revenue > 0
                      ? Math.min(
                          100,
                          Math.round(
                            (project.variableCosts / project.revenue) * 100
                          )
                        )
                      : 0;
                  const cfPct =
                    project.revenue > 0
                      ? Math.min(
                          100 - cvPct,
                          Math.round(
                            (project.fixedCosts / project.revenue) * 100
                          )
                        )
                      : 0;
                  const marginPct = Math.max(0, 100 - cvPct - cfPct);

                  return (
                    <article
                      key={project.id}
                      className={`rounded-xl border border-[#E2DFD7] bg-white p-5 sm:p-6 shadow-xs transition hover:shadow-md ${getCardTopAccent(
                        project.verdictCode
                      )}`}
                    >
                      {/* Point 1 : En-tête de la carte (Nom du projet + Badge Verdict 🟢/🟡/🔴) */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E2DFD7] bg-[#F9F8F6]">
                            {getProjectIcon(project.name, project.category)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-heading text-lg font-bold text-[#14241B]">
                                {project.name}
                              </h3>
                              <span className="rounded-md bg-[#F1EFEA] px-2 py-0.5 text-[11px] font-medium text-[#526058]">
                                {project.category}
                              </span>
                            </div>
                            {project.notes && (
                              <p className="mt-0.5 line-clamp-1 text-xs text-[#526058]">
                                {project.notes}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {/* Badge de couleur exigé : 🟢 Rentable, 🟡 À améliorer, 🔴 Déficitaire */}
                          <span
                            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold tracking-wide shadow-2xs ${getVerdictBadgeStyle(
                              project.verdictCode
                            )}`}
                          >
                            {project.badge}
                          </span>

                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteProject(project.id, project.name)
                            }
                            title={`Supprimer le projet ${project.name}`}
                            className="rounded-lg p-1.5 text-[#526058] opacity-60 transition hover:bg-[#FEE2E2] hover:text-[#7F1D1D] hover:opacity-100 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Point 2 : Indicateur Vedette — LA MARGE PROPRE */}
                      <div className="mt-5 rounded-xl border border-[#E2DFD7] bg-[#F9F8F6] p-4">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div>
                            <span className="text-xs font-semibold uppercase tracking-wider text-[#526058]">
                              Marge Propre (Résultat Net Analytique)
                            </span>
                            <div className="mt-1 flex items-baseline gap-2.5">
                              <span
                                className={`font-mono-tabular text-2xl font-extrabold sm:text-3xl ${
                                  project.margePropre > 0
                                    ? "text-[#14532D]"
                                    : project.margePropre < 0
                                    ? "text-[#7F1D1D]"
                                    : "text-[#78350F]"
                                }`}
                              >
                                {formatMoney(project.margePropre, true)}
                              </span>
                              <span
                                className={`font-mono-tabular inline-flex items-center gap-0.5 rounded-md px-2 py-0.5 text-xs font-bold ${
                                  project.margePropre > 0
                                    ? "bg-[#DCFCE7] text-[#14532D]"
                                    : project.margePropre < 0
                                    ? "bg-[#FEE2E2] text-[#7F1D1D]"
                                    : "bg-[#FEF3C7] text-[#78350F]"
                                }`}
                              >
                                {project.margePropre >= 0 ? (
                                  <TrendingUp className="h-3.5 w-3.5" />
                                ) : (
                                  <TrendingDown className="h-3.5 w-3.5" />
                                )}
                                {project.margePropreRate > 0 ? "+" : ""}
                                {project.margePropreRate}% du CA
                              </span>
                            </div>
                          </div>

                          <div className="text-right">
                            <span className="text-[11px] font-medium text-[#526058]">
                              Seuil de rentabilité
                            </span>
                            <div className="font-mono-tabular text-sm font-bold text-[#14241B]">
                              {formatMoney(project.seuilRentabilite)}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Point 3 : Grille 2x2 de décomposition (CA, MCV, Charges Variables, Charges Fixes) */}
                      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="rounded-lg border border-[#E2DFD7]/80 bg-white p-3">
                          <div className="text-[11px] font-medium text-[#526058]">
                            Chiffre d&apos;Affaires
                          </div>
                          <div className="font-mono-tabular mt-1 text-sm font-bold text-[#14241B]">
                            {formatMoney(project.revenue)}
                          </div>
                        </div>

                        <div className="rounded-lg border border-[#E2DFD7]/80 bg-white p-3">
                          <div className="flex items-center justify-between text-[11px] font-medium text-[#526058]">
                            <span>MCV</span>
                            <span className="font-mono-tabular font-semibold text-[#1B5E3A]">
                              {project.mcvRate}%
                            </span>
                          </div>
                          <div className="font-mono-tabular mt-1 text-sm font-bold text-[#1B5E3A]">
                            {formatMoney(project.mcv)}
                          </div>
                        </div>

                        <div className="rounded-lg border border-[#E2DFD7]/80 bg-white p-3">
                          <div className="text-[11px] font-medium text-[#526058]">
                            Charges Variables
                          </div>
                          <div className="font-mono-tabular mt-1 text-sm font-semibold text-[#526058]">
                            -{formatMoney(project.variableCosts)}
                          </div>
                        </div>

                        <div className="rounded-lg border border-[#E2DFD7]/80 bg-white p-3">
                          <div className="text-[11px] font-medium text-[#526058]">
                            Charges Fixes
                          </div>
                          <div className="font-mono-tabular mt-1 text-sm font-semibold text-[#526058]">
                            -{formatMoney(project.fixedCosts)}
                          </div>
                        </div>
                      </div>

                      {/* Point 4 : Barre de structure des coûts & Recommandation */}
                      <div className="mt-4 pt-2">
                        <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#526058]">
                          <span>
                            Structure du CA : Charges Totales (
                            {formatMoney(project.totalCosts)})
                          </span>
                          <span className="font-mono-tabular font-semibold">
                            {project.revenue > 0
                              ? `${Math.round(
                                  (project.totalCosts / project.revenue) * 100
                                )}% absorbé par les charges`
                              : "0%"}
                          </span>
                        </div>
                        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#F1EFEA]">
                          <div
                            style={{ width: `${cvPct}%` }}
                            title={`Charges Variables : ${cvPct}%`}
                            className="bg-[#D97724] transition-all duration-300"
                          />
                          <div
                            style={{ width: `${cfPct}%` }}
                            title={`Charges Fixes : ${cfPct}%`}
                            className="bg-[#64748B] transition-all duration-300"
                          />
                          {project.margePropre > 0 && (
                            <div
                              style={{ width: `${marginPct}%` }}
                              title={`Marge Propre : ${marginPct}%`}
                              className="bg-[#16A34A] transition-all duration-300"
                            />
                          )}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#526058]">
                          <div className="flex items-center gap-3">
                            <span className="inline-flex items-center gap-1">
                              <span className="h-2 w-2 rounded-full bg-[#D97724]" />
                              Variables ({cvPct}%)
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <span className="h-2 w-2 rounded-full bg-[#64748B]" />
                              Fixes ({cfPct}%)
                            </span>
                            {project.margePropre > 0 ? (
                              <span className="inline-flex items-center gap-1 font-medium text-[#14532D]">
                                <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                                Marge ({marginPct}%)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-medium text-[#7F1D1D]">
                                <AlertTriangle className="h-3 w-3" />
                                Déficit de couverture
                              </span>
                            )}
                          </div>
                        </div>

                        <p className="mt-2.5 rounded-lg bg-[#F1EFEA]/70 px-3 py-2 text-xs text-[#526058]">
                          <strong className="font-semibold text-[#14241B]">
                            Diagnostic :{" "}
                          </strong>
                          {project.recommendation}
                        </p>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* ============================================================== */}
          {/* COLONNE DROITE (5 cols) : FORMULAIRE D'AJOUT DE PROJET         */}
          {/* ============================================================== */}
          <aside className="lg:col-span-5" aria-label="Ajouter un projet">
            <div className="sticky top-24 rounded-xl border border-[#E2DFD7] bg-white p-5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between border-b border-[#E2DFD7] pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1B5E3A]/10 text-[#1B5E3A]">
                    <Calculator className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-heading text-base font-bold text-[#14241B] sm:text-lg">
                      Ajouter un projet et ses charges
                    </h2>
                    <p className="text-xs text-[#526058]">
                      Simulez et enregistrez une nouvelle activité
                    </p>
                  </div>
                </div>
              </div>

              {/* Modèles de saisie rapide (1 clic) */}
              <div className="mt-4">
                <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#526058]">
                  <Sparkles className="h-3 w-3 text-[#D97724]" />
                  Exemples rapides à tester :
                </span>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      applyPreset({
                        name: "Maraîchage Bio",
                        category: "Agriculture",
                        revenue: 8200,
                        variableCosts: 2900,
                        fixedCosts: 1950,
                        notes:
                          "Tomates, oignons, irrigation goutte-à-goutte et main d'œuvre.",
                      })
                    }
                    className="rounded-lg border border-[#E2DFD7] bg-[#F9F8F6] px-2.5 py-1 text-xs font-medium text-[#14241B] transition hover:border-[#1B5E3A] hover:bg-[#DCFCE7]/40 cursor-pointer"
                  >
                    + Maraîchage (🟢)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      applyPreset({
                        name: "Atelier Volaille Ponte",
                        category: "Élevage",
                        revenue: 6500,
                        variableCosts: 4300,
                        fixedCosts: 1650,
                        notes:
                          "Poules pondeuses, aliment ponte, alvéoles et transport.",
                      })
                    }
                    className="rounded-lg border border-[#E2DFD7] bg-[#F9F8F6] px-2.5 py-1 text-xs font-medium text-[#14241B] transition hover:border-[#D97724] hover:bg-[#FEF3C7]/40 cursor-pointer"
                  >
                    + Ponte Œufs (🟡)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      applyPreset({
                        name: "Kiosque Multiservices",
                        category: "Commerce",
                        revenue: 4800,
                        variableCosts: 3600,
                        fixedCosts: 1750,
                        notes: "Loyer emplacement, stock cartes et gardiennage.",
                      })
                    }
                    className="rounded-lg border border-[#E2DFD7] bg-[#F9F8F6] px-2.5 py-1 text-xs font-medium text-[#14241B] transition hover:border-[#DC2626] hover:bg-[#FEE2E2]/40 cursor-pointer"
                  >
                    + Kiosque (🔴)
                  </button>
                </div>
              </div>

              {/* Formulaire */}
              <form onSubmit={handleAddProject} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="project-name"
                      className="block text-xs font-semibold text-[#14241B]"
                    >
                      Nom du projet <span className="text-[#DC2626]">*</span>
                    </label>
                    <input
                      id="project-name"
                      type="text"
                      required
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="Ex: Riz, Poulet, Épicerie, Maïs..."
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#D5D1C8] bg-white px-3.5 text-sm text-[#14241B] placeholder:text-[#526058]/60 focus:border-[#1B5E3A] focus:ring-2 focus:ring-[#1B5E3A]/20 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="project-category"
                      className="block text-xs font-semibold text-[#14241B]"
                    >
                      Secteur
                    </label>
                    <select
                      id="project-category"
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#D5D1C8] bg-white px-3 text-sm text-[#14241B] focus:border-[#1B5E3A] focus:ring-2 focus:ring-[#1B5E3A]/20 focus:outline-none"
                    >
                      <option value="Agriculture">Agriculture</option>
                      <option value="Élevage">Élevage</option>
                      <option value="Commerce">Commerce</option>
                      <option value="Transformation">Transformation</option>
                      <option value="Services">Services</option>
                    </select>
                  </div>
                </div>

                {/* Chiffre d'Affaires */}
                <div>
                  <label
                    htmlFor="project-revenue"
                    className="block text-xs font-semibold text-[#14241B]"
                  >
                    Chiffre d&apos;Affaires (Ventes / Produits en{" "}
                    {currency === "EUR" ? "€" : "FCFA"}){" "}
                    <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    id="project-revenue"
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={formRevenue}
                    onChange={(e) => setFormRevenue(e.target.value)}
                    placeholder="Ex: 12000"
                    className="font-mono-tabular mt-1.5 h-11 w-full rounded-xl border border-[#D5D1C8] bg-white px-3.5 text-sm text-[#14241B] placeholder:text-[#526058]/60 focus:border-[#1B5E3A] focus:ring-2 focus:ring-[#1B5E3A]/20 focus:outline-none"
                  />
                </div>

                {/* Charges Variables & Charges Fixes */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="project-cv"
                      className="block text-xs font-semibold text-[#14241B]"
                    >
                      Charges Variables ({currency === "EUR" ? "€" : "FCFA"})
                    </label>
                    <p className="text-[11px] text-[#526058]">
                      Semences, poussins, stocks...
                    </p>
                    <input
                      id="project-cv"
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={formVariableCosts}
                      onChange={(e) => setFormVariableCosts(e.target.value)}
                      placeholder="Ex: 5500"
                      className="font-mono-tabular mt-1.5 h-11 w-full rounded-xl border border-[#D5D1C8] bg-white px-3.5 text-sm text-[#14241B] placeholder:text-[#526058]/60 focus:border-[#1B5E3A] focus:ring-2 focus:ring-[#1B5E3A]/20 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="project-cf"
                      className="block text-xs font-semibold text-[#14241B]"
                    >
                      Charges Fixes ({currency === "EUR" ? "€" : "FCFA"})
                    </label>
                    <p className="text-[11px] text-[#526058]">
                      Loyer, salaires, énergie...
                    </p>
                    <input
                      id="project-cf"
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={formFixedCosts}
                      onChange={(e) => setFormFixedCosts(e.target.value)}
                      placeholder="Ex: 2800"
                      className="font-mono-tabular mt-1.5 h-11 w-full rounded-xl border border-[#D5D1C8] bg-white px-3.5 text-sm text-[#14241B] placeholder:text-[#526058]/60 focus:border-[#1B5E3A] focus:ring-2 focus:ring-[#1B5E3A]/20 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Notes optionnelles */}
                <div>
                  <label
                    htmlFor="project-notes"
                    className="block text-xs font-semibold text-[#14241B]"
                  >
                    Détail des charges (optionnel)
                  </label>
                  <input
                    id="project-notes"
                    type="text"
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    placeholder="Ex: Intrants agricoles, transport, location dépôt..."
                    className="mt-1.5 h-10 w-full rounded-xl border border-[#D5D1C8] bg-white px-3.5 text-xs text-[#14241B] placeholder:text-[#526058]/60 focus:border-[#1B5E3A] focus:ring-2 focus:ring-[#1B5E3A]/20 focus:outline-none"
                  />
                </div>

                {/* Aperçu en direct des calculs avant soumission */}
                <div className="rounded-xl border border-[#E2DFD7] bg-[#F9F8F6] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#526058]">
                      Aperçu Viabilité en Direct
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${getVerdictBadgeStyle(
                        livePreview.verdictCode
                      )}`}
                    >
                      {livePreview.badge}
                    </span>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-[#E2DFD7] pt-2.5">
                    <div>
                      <span className="text-[11px] text-[#526058]">
                        MCV calculée :
                      </span>
                      <div className="font-mono-tabular text-sm font-bold text-[#14241B]">
                        {formatMoney(livePreview.mcv)}{" "}
                        <span className="text-xs font-normal text-[#526058]">
                          ({livePreview.mcvRate}%)
                        </span>
                      </div>
                    </div>
                    <div>
                      <span className="text-[11px] text-[#526058]">
                        Marge Propre :
                      </span>
                      <div
                        className={`font-mono-tabular text-sm font-extrabold ${
                          livePreview.margePropre > 0
                            ? "text-[#14532D]"
                            : livePreview.margePropre < 0
                            ? "text-[#7F1D1D]"
                            : "text-[#78350F]"
                        }`}
                      >
                        {formatMoney(livePreview.margePropre, true)}{" "}
                        <span className="text-xs font-normal">
                          ({livePreview.margePropreRate}%)
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bouton de soumission */}
                <button
                  type="submit"
                  disabled={isSubmittingForm}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1B5E3A] px-5 text-sm font-bold text-white shadow-xs transition hover:bg-[#14472C] active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                >
                  <PlusCircle className="h-4 w-4" />
                  <span>
                    {isSubmittingForm
                      ? "Enregistrement en cours..."
                      : "Ajouter le projet à l'analyse"}
                  </span>
                </button>
              </form>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
