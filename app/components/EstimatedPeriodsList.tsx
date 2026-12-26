"use client"

import { useEffect, useState } from "react";

interface Period {
  id: string;
  params: {
    from: string;
    to: string;
    kcal: number;
    quality: string;
    note: string;
  };
  added: number;
  skipped: number;
  createdAt: string;
}

export default function EstimatedPeriodsList({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
  const [periods, setPeriods] = useState<Period[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const fetchPeriods = async () => {
      try {
        const response = await fetch("/api/periods", { cache: "no-store" });
        if (!response.ok) throw new Error("Failed to fetch periods");
        const data = await response.json();
        if (!cancelled) {
          setPeriods(data.periods);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("Périodes estimées indisponibles.");
      }
    };

    fetchPeriods();

    return () => { cancelled = true; };
  }, [refreshKey]);

  const handleDelete = async (id: string, added: number) => {
    if (!window.confirm(`Supprimer les ${added} jours estimés de cette période ? Les aliments ajoutés à la main restent.`)) return;

    try {
      const response = await fetch(`/api/periods?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Failed to delete period");
      setPeriods(prev => prev.filter(period => period.id !== id));
      onChanged();
    } catch {
      setError("Suppression impossible.");
    }
  };

  const fr = (dateString: string) => new Date(dateString + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

  if (periods.length === 0 && !error) return null;

  return (
    <section aria-label="Périodes estimées" className="mt-4">
      <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">Périodes estimées</h3>
      {error && <p role="alert" className="text-[12px] text-[var(--danger)] mt-2">{error}</p>}
      <ul className="mt-2 space-y-2">
        {periods.map(({ id, params: { from, to, note }, added }) => (
          <li key={id} className="flex flex-col p-2 border border-[var(--border)] rounded">
            <div className="text-[12px]">
              Du {fr(from)} au {fr(to)} · {added} {added === 1 ? "jour estimé" : "jours estimés"}
            </div>
            {note && <div className="text-[12px] mt-1">{note}</div>}
            <button
              type="button"
              onClick={() => handleDelete(id, added)}
              aria-label={`Annuler la période du ${fr(from)} au ${fr(to)}`}
              className="mt-2 min-h-[44px] text-[12px] text-[var(--danger)]"
            >
              Annuler cette période
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
