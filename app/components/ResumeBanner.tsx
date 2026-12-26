"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { IconPlayerPlay, IconX } from "@tabler/icons-react";
import { RESUME_DAYS, resumeShare, type Pause, type ResumePlan, type RestartSuggestion } from "@/app/lib/pause";

interface PauseState {
  today: string;
  pauses: Pause[];
  resume: ResumePlan | null;
  active: Pause | null;
  suggestion: RestartSuggestion | null;
  bilan: {
    weightBefore: number | null;
    weightNow: number | null;
    lastFace: string | null;
    lastEye: string | null;
  } | null;
}

export default function ResumeBanner() {
  const router = useRouter();
  const [data, setData] = useState<PauseState | null>(null);
  const [days, setDays] = useState<number>(10);
  const [calories, setCalories] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState<string | null>(null);
  const [bump, setBump] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/pause", { cache: "no-store" });
        if (!res.ok) throw new Error("fetch failed");
        const json = (await res.json()) as PauseState;
        if (!cancelled) {
          setData(json);
          setHidden(localStorage.getItem("resumeBannerHidden"));
        }
      } catch {
        if (!cancelled) {
          setData(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bump]);

  const fr = (d: string): string =>
    new Date(d + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" });

  const fmtKg = (n: number): string =>
    n.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const handleResume = async () => {
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        action: "resume",
        days,
        calories,
      };
      if (data?.active) {
        body.pauseId = data.active.id;
      } else if (data?.suggestion?.pauseId) {
        body.pauseId = data.suggestion.pauseId;
      } else if (data?.suggestion) {
        body.from = data.suggestion.from;
        body.to = data.suggestion.to;
      }
      const res = await fetch("/api/pause", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        let msg = "Enregistrement impossible.";
        try {
          const j = (await res.json()) as { error?: string };
          if (j.error) msg = j.error;
        } catch {
          // ignore
        }
        setError(msg);
        return;
      }
      setBump((b) => b + 1);
      router.refresh();
    } catch {
      setError("Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/pause?resume=1", { method: "DELETE" });
      if (!res.ok) {
        let msg = "Enregistrement impossible.";
        try {
          const j = (await res.json()) as { error?: string };
          if (j.error) msg = j.error;
        } catch {
          // ignore
        }
        setError(msg);
        return;
      }
      setBump((b) => b + 1);
      router.refresh();
    } catch {
      setError("Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };

  if (!data) return null;

  const bilan = data.bilan;
  const bilanItems: string[] = [];
  if (bilan) {
    if (bilan.weightBefore !== null && bilan.weightNow !== null) {
      const diff = bilan.weightNow - bilan.weightBefore;
      const sign = diff >= 0 ? "+" : "";
      bilanItems.push(
        `Poids : ${fmtKg(bilan.weightBefore)} kg avant la pause, ${fmtKg(bilan.weightNow)} kg à la dernière mesure (${sign}${fmtKg(diff)} kg)`
      );
    } else if (bilan.weightBefore !== null) {
      bilanItems.push(`Dernier poids connu : ${fmtKg(bilan.weightBefore)} kg`);
    }
    if (bilan.lastFace) {
      bilanItems.push(`Dernier scan du visage : ${fr(bilan.lastFace)}`);
    }
    if (bilan.lastEye) {
      bilanItems.push(`Dernier scan de l'œil : ${fr(bilan.lastEye)}`);
    }
  }

  const resumeForm = (
    <fieldset className="mt-3">
      <legend className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
        Remontée des objectifs sur
      </legend>
      <div className="flex flex-wrap gap-2 mt-2">
        {RESUME_DAYS.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={days === n}
            onClick={() => setDays(n)}
            className="min-h-[44px] px-3 rounded-md text-sm border transition-colors"
            style={{
              color: days === n ? "var(--accent)" : "var(--text-secondary)",
              borderColor: days === n ? "var(--accent)" : "var(--border)",
              backgroundColor: days === n ? "var(--accent-bg)" : "var(--layer-1)",
            }}
          >
            {n} jours
          </button>
        ))}
      </div>
      <label className="flex min-h-[44px] items-center gap-3 mt-2 text-sm cursor-pointer" style={{ color: "var(--text-primary)" }}>
        <input
          type="checkbox"
          checked={calories}
          onChange={(e) => setCalories(e.target.checked)}
          className="h-5 w-5 shrink-0"
        />
        Réduire aussi les calories au début (90 % puis retour à 100 %)
      </label>
      <p className="text-xs mt-2" style={{ color: "var(--text-secondary)" }}>
        Les pas démarrent à 60 % de ton objectif et remontent chaque jour.
      </p>
      <button
        type="button"
        onClick={handleResume}
        disabled={busy}
        className="min-h-[44px] mt-3 px-4 rounded-md text-sm font-medium flex items-center gap-2 disabled:opacity-50"
        style={{ backgroundColor: "var(--accent-bg)", border: "1px solid var(--accent)", color: "var(--text-primary)" }}
      >
        <IconPlayerPlay size={16} />
        Reprendre
      </button>
    </fieldset>
  );

  if (data.active) {
    const a = data.active;
    const text =
      `Depuis le ${fr(a.from)}` +
      (a.to ? ` jusqu'au ${fr(a.to)}` : "") +
      (a.reason ? ` : ${a.reason}` : "") +
      ". Ces jours ne comptent pas dans tes moyennes.";
    return (
      <section className="glass p-4 mb-4" aria-label="Reprise après une pause">
        <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
          En pause
        </h2>
        <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
          {text}
        </p>
        {bilanItems.length > 0 && (
          <ul className="mt-2 text-sm space-y-1" style={{ color: "var(--text-secondary)" }}>
            {bilanItems.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        )}
        {resumeForm}
        {error && (
          <p role="alert" className="text-sm mt-2" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        )}
      </section>
    );
  }

  if (data.suggestion && hidden !== data.suggestion.from) {
    const s = data.suggestion;
    const text = `${s.days} jours sans saisie, du ${fr(s.from)} au ${fr(s.to)}. Ces jours seront marqués en pause et ne compteront pas dans tes moyennes.`;
    return (
      <section className="glass p-4 mb-4" aria-label="Reprise après une pause">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
              Bon retour
            </h2>
            <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
              {text}
            </p>
          </div>
          <button
            type="button"
            aria-label="Masquer cette proposition"
            onClick={() => {
              localStorage.setItem("resumeBannerHidden", s.from);
              setHidden(s.from);
            }}
            className="w-11 h-11 min-h-[44px] shrink-0 ml-2 flex items-center justify-center rounded-md"
            style={{ color: "var(--text-secondary)", backgroundColor: "var(--layer-2)" }}
          >
            <IconX size={20} />
          </button>
        </div>
        {bilanItems.length > 0 && (
          <ul className="mt-2 text-sm space-y-1" style={{ color: "var(--text-secondary)" }}>
            {bilanItems.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        )}
        {resumeForm}
        {error && (
          <p role="alert" className="text-sm mt-2" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        )}
      </section>
    );
  }

  if (data.resume && resumeShare(data.resume, data.today) < 1) {
    const r = data.resume;
    const startMs = Date.parse(r.startDate + "T12:00:00");
    const todayMs = Date.parse(data.today + "T12:00:00");
    const elapsed = Math.round((todayMs - startMs) / 86400000);
    const left = r.days - elapsed;
    const text = `Reprise en douceur : ${left} jour${left > 1 ? "s" : ""} avant tes objectifs habituels.`;
    return (
      <section className="glass p-4 mb-4" aria-label="Reprise après une pause">
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          {text}
        </p>
        <button
          type="button"
          onClick={handleDelete}
          disabled={busy}
          className="min-h-[44px] mt-2 px-4 rounded-md text-sm font-medium disabled:opacity-50"
          style={{ backgroundColor: "var(--accent-bg)", border: "1px solid var(--accent)", color: "var(--text-primary)" }}
        >
          Revenir à mes objectifs habituels
        </button>
        {error && (
          <p role="alert" className="text-sm mt-2" style={{ color: "var(--danger)" }}>
            {error}
          </p>
        )}
      </section>
    );
  }

  return null;
}
