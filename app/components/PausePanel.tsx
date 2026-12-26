"use client";

import { useEffect, useId, useState } from "react";
import { type Pause } from "@/app/lib/pause";

function fr(d: string): string {
  return new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (typeof data === "object" && data !== null && "error" in data) {
      const serverError = (data as { error?: unknown }).error;
      if (typeof serverError === "string" && serverError.trim().length > 0) {
        return serverError;
      }
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export default function PausePanel({
  today,
  onChanged,
}: {
  today: string;
  onChanged: () => void;
}) {
  const [pauses, setPauses] = useState<Pause[]>([]);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bump, setBump] = useState(0);

  const baseId = useId();
  const fromId = `${baseId}-from`;
  const toId = `${baseId}-to`;
  const reasonId = `${baseId}-reason`;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/pause", { cache: "no-store" });
        if (!response.ok) {
          if (!cancelled) setError("Pauses indisponibles.");
          return;
        }
        const data = (await response.json()) as { pauses: Pause[] };
        if (!cancelled) {
          setPauses(data.pauses);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("Pauses indisponibles.");
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [bump]);

  async function handleSubmit(event: { preventDefault: () => void }) {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setError(null);

    try {
      const response = await fetch("/api/pause", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "declare",
          from,
          to: to || null,
          reason,
        }),
      });

      if (!response.ok) {
        setError(await readError(response, "Enregistrement impossible."));
        return;
      }

      setTo("");
      setReason("");
      setBump((value) => value + 1);
      onChanged();
    } catch {
      setError("Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: Pause["id"]) {
    const confirmed = window.confirm(
      "Supprimer cette pause ? Ses jours compteront de nouveau dans tes moyennes.",
    );
    if (!confirmed) return;

    setError(null);

    try {
      const response = await fetch(
        `/api/pause?id=${encodeURIComponent(String(id))}`,
        { method: "DELETE" },
      );

      if (!response.ok) {
        setError(await readError(response, "Suppression impossible."));
        return;
      }

      setBump((value) => value + 1);
      onChanged();
    } catch {
      setError("Suppression impossible.");
    }
  }

  const orderedPauses = [...pauses].reverse();

  return (
    <section
      aria-label="Pauses"
      className="glass mt-4 rounded-2xl p-4"
    >
      <h3
        className="text-base font-semibold"
        style={{ color: "var(--text-primary)" }}
      >
        Pauses (vacances, maladie)
      </h3>
      <p className="mt-1 text-xs" style={{ color: "var(--text-secondary)" }}>
        Les jours de pause ne comptent ni dans la série, ni dans les moyennes, ni dans les corrélations.
      </p>

      <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label
            htmlFor={fromId}
            className="text-xs font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Début
          </label>
          <input
            id={fromId}
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            required
            className="min-h-[44px] w-full rounded-lg border px-3 text-sm"
            style={{
              backgroundColor: "var(--layer-2)",
              borderColor: "var(--border)",
              color: "var(--text-primary)",
            }}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor={toId}
            className="text-xs font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Fin (facultative)
          </label>
          <input
            id={toId}
            type="date"
            value={to}
            min={from}
            onChange={(event) => setTo(event.target.value)}
            className="min-h-[44px] w-full rounded-lg border px-3 text-sm"
            style={{
              backgroundColor: "var(--layer-2)",
              borderColor: "var(--border)",
              color: "var(--text-primary)",
            }}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor={reasonId}
            className="text-xs font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            Motif (facultatif)
          </label>
          <input
            id={reasonId}
            type="text"
            value={reason}
            maxLength={80}
            onChange={(event) => setReason(event.target.value)}
            className="min-h-[44px] w-full rounded-lg border px-3 text-sm"
            style={{
              backgroundColor: "var(--layer-2)",
              borderColor: "var(--border)",
              color: "var(--text-primary)",
            }}
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="min-h-[44px] rounded-lg border px-4 text-sm font-medium disabled:opacity-60"
          style={{
            backgroundColor: "var(--accent-bg)",
            borderColor: "var(--accent)",
            color: "var(--text-primary)",
          }}
        >
          Déclarer la pause
        </button>
      </form>

      {error ? (
        <p role="alert" className="mt-3 text-xs" style={{ color: "var(--danger)" }}>
          {error}
        </p>
      ) : null}

      <ul className="mt-4 flex flex-col gap-2">
        {orderedPauses.map((pause) => {
          const period = pause.to
            ? `Du ${fr(pause.from)} au ${fr(pause.to)}`
            : `Depuis le ${fr(pause.from)}`;
          const label = pause.reason ? `${period} : ${pause.reason}` : period;

          return (
            <li
              key={pause.id}
              className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
              style={{
                backgroundColor: "var(--layer-2)",
                borderColor: "var(--border)",
              }}
            >
              <span className="text-sm" style={{ color: "var(--text-primary)" }}>
                {label}
              </span>
              <button
                type="button"
                onClick={() => void handleDelete(pause.id)}
                aria-label={`Supprimer la pause du ${fr(pause.from)}`}
                className="min-h-[44px] rounded-lg border px-3 text-xs font-medium"
                style={{
                  backgroundColor: "var(--layer-1)",
                  borderColor: "var(--border-strong)",
                  color: "var(--danger)",
                }}
              >
                Supprimer
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
