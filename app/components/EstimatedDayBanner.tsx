"use client";

import { useEffect, useState } from "react";
import DayPlanEditor from "@/app/components/DayPlanEditor";
import type { DayPlan } from "@/app/lib/period-plan";

type DayPlanResult = {
  key: string;
  day: {
    periodId: string;
    plan: DayPlan;
  } | null;
};

export default function EstimatedDayBanner({ date, onChanged }: { date: string; onChanged: () => void }) {
  const [res, setRes] = useState<DayPlanResult | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<DayPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const fetchData = async () => {
      try {
        const response = await fetch(`/api/periods?date=${date}`, { cache: "no-store" });
        if (!response.ok) {
          throw new Error("Fetch failed");
        }
        const data = await response.json();

        if (!cancelled) {
          setRes({ key: date, day: data.day });
        }
      } catch {
        if (!cancelled) {
          setRes({ key: date, day: null });
        }
      }
    };

    fetchData();

    return () => {
      cancelled = true;
    };
  }, [date]);

  const handleEditClick = () => {
    if (res?.day?.plan) {
      setDraft({ ...res.day.plan });
      setIsEditing(true);
    }
  };

  const handleSave = async () => {
    if (!draft) return;

    setBusy(true);

    try {
      const response = await fetch("/api/periods", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ date, plan: { ...draft, confirmed: true } }),
      });

      if (response.ok) {
        const data = await response.json();
        setRes({ key: date, day: data.day });
        setIsEditing(false);
        setDraft(null);
        setError(null);
        onChanged();
      } else {
        setError("Enregistrement impossible.");
      }
    } catch {
      setError("Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    setDraft(null);
    setError(null);
  };

  if (!res || res.key !== date || !res.day) {
    return null;
  }

  const { plan } = res.day;

  return (
    <section className="glass p-3 mb-4" aria-label="Jour estimé">
      <h2 className="text-[13px] font-semibold">Jour estimé</h2>
      <p className="text-[12px] text-[var(--text-secondary)]">
        {`${plan.kcal} kcal ${plan.quality === "balanced" ? "équilibrées" : "déséquilibrées"}${plan.ecart ? ", un écart" : ""}${plan.drinks ? `, ${plan.drinks} verre${plan.drinks > 1 ? "s" : ""}` : ""} · ressenti ${plan.feeling.energy}/${plan.feeling.mood}/${plan.feeling.sleep}${plan.confirmed ? "" : " · non confirmé"}`}
      </p>
      {plan.note && <p className="text-[12px] text-[var(--text-secondary)]">{plan.note}</p>}
      <button
        type="button"
        className="min-h-[44px] px-3 rounded-md border text-[13px]"
        style={{
          color: "var(--text-primary)",
          borderColor: "var(--border-strong)",
          backgroundColor: "var(--layer-1)",
        }}
        aria-expanded={isEditing}
        onClick={handleEditClick}
      >
        Modifier ce jour
      </button>
      {isEditing && draft && (
        <div>
          <DayPlanEditor plan={draft} onChange={setDraft} />
          <div className="flex gap-2 mt-2">
            <button
              type="button"
              className="min-h-[44px] px-3 rounded-md border text-[13px]"
              style={{
                color: "var(--text-primary)",
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--layer-1)",
              }}
              disabled={busy}
              onClick={handleSave}
            >
              Enregistrer
            </button>
            <button
              type="button"
              className="min-h-[44px] px-3 rounded-md border text-[13px]"
              style={{
                color: "var(--text-primary)",
                borderColor: "var(--border-strong)",
                backgroundColor: "var(--layer-1)",
              }}
              disabled={busy}
              onClick={handleCancel}
            >
              Annuler
            </button>
          </div>
          {error && <p role="alert" className="text-[12px]" style={{ color: "var(--danger)" }}>{error}</p>}
        </div>
      )}
      <p className="text-[12px] text-[var(--text-secondary)]">
        Les aliments ajoutés à la main ce jour-là sont conservés.
      </p>
    </section>
  );
}
