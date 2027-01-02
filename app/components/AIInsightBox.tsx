"use client";

import Glyph from "@/app/components/Glyph";
import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { IconSparkles, IconRefresh, IconChevronDown, IconChevronUp, IconLeaf } from "@tabler/icons-react";

interface Props {
  type:       "journal" | "dashboard" | "activity" | "progress" | "micronutrients";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data:       Record<string, any>;
  label?:     string;    // optional override for the header label
  delay?:     number;    // ms before auto-loading (default 600)
  autoLoad?:  boolean;   // si false (défaut) : attend un clic utilisateur
}

export default function AIInsightBox({ type, data, label, delay = 600, autoLoad = false }: Props) {
  const [text,      setText]      = useState<string | null>(null);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState(false);
  const [launched,  setLaunched]  = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [pauseNote, setPauseNote] = useState("");
  const didLoad = useRef(false);

  const load = useCallback(async () => {
    setLaunched(true);
    setLoading(true);
    setError(false);
    try {
      const res = await fetch("/api/ai/insight", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ type, data: { ...data, _hourOfDay: new Date().getHours() } }),
      });
      if (!res.ok) throw new Error("API error");
      const json = await res.json() as { insight: string; pauseNote: string };
      setText(json.insight ?? "");
      setPauseNote(json.pauseNote ?? "");
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [type, data]);

  // Auto-load seulement si autoLoad=true
  useEffect(() => {
    if (!autoLoad) return;
    if (didLoad.current) return;
    didLoad.current = true;
    const t = setTimeout(load, delay);
    return () => clearTimeout(t);
  }, [autoLoad, load, delay]);

  // ── Label per type
  const LABELS: Record<Props["type"], string> = {
    journal:        "Analyse nutritionnelle du jour",
    dashboard:      "Bilan de la journée",
    activity:       "Analyse de performance",
    progress:       "Mise en perspective",
    micronutrients: "Analyse micronutriments",
  };
  const ICONS: Record<Props["type"], string> = {
    journal:        "salad",
    dashboard:      "star",
    activity:       "medal",
    progress:       "trending-up",
    micronutrients: "pill",
  };

  const displayLabel = label ?? LABELS[type];
  const icon         = ICONS[type];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="relative rounded-2xl overflow-hidden"
      style={{
        background: "linear-gradient(135deg, rgba(139,92,246,0.08) 0%, rgba(59,130,246,0.06) 100%)",
        border: "1px solid transparent",
        backgroundClip: "padding-box",
      }}
    >
      {/* Gradient border trick */}
      <div
        className="absolute inset-0 rounded-2xl pointer-events-none"
        style={{
          padding: "1px",
          background: "linear-gradient(135deg, rgba(139,92,246,0.45), rgba(59,130,246,0.3), rgba(139,92,246,0.15))",
          WebkitMask: "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
          WebkitMaskComposite: "xor",
          maskComposite: "exclude",
          borderRadius: "inherit",
        }}
      />

      <div className="relative p-4">
        {/* Header */}
        <div className={`flex items-center justify-between ${text && collapsed ? "" : "mb-3"}`}>
          <button
            className="flex items-center gap-2 flex-1 min-w-0 text-left"
            onClick={() => text && setCollapsed(c => !c)}
            style={{ cursor: text ? "pointer" : "default" }}
          >
            <div className="flex items-center justify-center w-6 h-6 rounded-lg flex-shrink-0"
              style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.25), rgba(59,130,246,0.2))" }}>
              <IconSparkles size={12} stroke={2} style={{ color: "var(--protein)" }} />
            </div>
            <span className="text-[12px] font-semibold tracking-wide uppercase"
              style={{ color: "var(--protein)", letterSpacing: "0.06em" }}>
              IA
            </span>
            <span className="text-[12px] truncate" style={{ color: "var(--text-muted)" }}>
              · {displayLabel}
            </span>
            {text && (
              <span className="ml-1 flex-shrink-0" style={{ color: "var(--text-muted)" }}>
                {collapsed
                  ? <IconChevronDown size={10} stroke={2} />
                  : <IconChevronUp size={10} stroke={2} />
                }
              </span>
            )}
          </button>

          <div className="flex items-center gap-1.5 flex-shrink-0 ml-2">
            {/* Refresh button */}
            <button
              onClick={load}
              disabled={loading}
              className="flex items-center justify-center w-6 h-6 rounded-lg transition-all"
              style={{
                background: "rgba(139,92,246,0.1)",
                border: "1px solid rgba(139,92,246,0.2)",
                opacity: loading ? 0.5 : 1,
              }}
              title="Actualiser l'analyse"
            >
              <IconRefresh
                size={11}
                stroke={2}
                style={{ color: "var(--protein)" }}
                className={loading ? "animate-spin" : ""}
              />
            </button>
          </div>
        </div>

        {/* Bouton initial si pas encore lancé */}
        {!launched && !autoLoad && !collapsed && (
          <button
            onClick={load}
            className="mx-auto flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-medium transition-all active:scale-95"
            style={{
              background: "rgba(139,92,246,0.08)",
              border: "1px solid rgba(139,92,246,0.2)",
              color: "var(--protein)",
            }}
          >
            <IconSparkles size={11} stroke={2} />
            Lancer l&apos;analyse IA
          </button>
        )}

        {/* Content — hidden when collapsed (but kept in DOM for perf) */}
        <AnimatePresence>
          {collapsed && text && (
            <motion.div
              key="collapsed-hint"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-1"
            >
              <p className="text-[12px] truncate" style={{ color: "var(--text-muted)" }}>
                <Glyph name={icon} /> {text.slice(0, 60)}…
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Content */}
        <AnimatePresence mode="wait">
          {!collapsed && loading && !text && (
            <motion.div
              key="skeleton"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-2"
            >
              {[1, 0.75, 0.5].map((w, i) => (
                <div
                  key={i}
                  className="rounded-full animate-pulse"
                  style={{
                    height: 10,
                    width: `${w * 100}%`,
                    background: "rgba(139,92,246,0.12)",
                  }}
                />
              ))}
            </motion.div>
          )}

          {!collapsed && error && !loading && (
            <motion.p
              key="error"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-[12px]"
              style={{ color: "var(--text-muted)" }}
            >
              Impossible de charger l&apos;analyse. Réessayez.
            </motion.p>
          )}

          {!collapsed && text && (
            <motion.div
              key="text"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3 }}
            >
              {/* Decorative icon */}
              <span className="float-left text-[22px] mr-2 mt-0.5 leading-none select-none">
                <Glyph name={icon} />
              </span>
              <p
                className="text-[13px] leading-relaxed"
                style={{ color: "var(--text-primary)" }}
              >
                {text}
              </p>
              {loading && (
                <span className="inline-block w-2 h-2 rounded-full ml-1 animate-pulse"
                  style={{ background: "var(--protein)", verticalAlign: "middle" }} />
              )}
              {pauseNote && (
                <p className="text-[12px] leading-relaxed mt-2 flex items-start gap-1.5" style={{ color: "var(--text-secondary)" }}>
                  <IconLeaf size={13} aria-hidden className="flex-shrink-0 mt-0.5" style={{ color: "var(--fiber)" }} />
                  {pauseNote}
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
