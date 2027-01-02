"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { format, subDays } from "date-fns";
import { fr } from "date-fns/locale";
import {
  AreaChart, Area, XAxis, Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { IconPill, IconFlask, IconChevronDown, IconChevronUp } from "@tabler/icons-react";
import type { SupplementProduct, MicronutrientCode } from "@/app/lib/types";
import { MICRONUTRIENT_DB } from "@/app/lib/micronutrients";
import { useCustomNutrients } from "@/app/lib/useCustomNutrients";
import type { SupplementsProgressResponse } from "@/app/api/supplements-progress/route";
import AIInsightBox from "@/app/components/AIInsightBox";

function microInfo(code: MicronutrientCode) {
  return MICRONUTRIENT_DB[code] ?? { code, label: code, symbol: code.slice(0, 3).toUpperCase(), unit: "", color: "var(--text-secondary)" };
}

const FREQUENCY_PER_DAY: Record<SupplementProduct["frequency"], number> = {
  once: 1,
  twice: 2,
  thrice: 3,
  four_times: 4,
};

function avg(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export default function SupplementsProgressSection() {
  useCustomNutrients();
  const [data, setData] = useState<SupplementsProgressResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [days, setDays] = useState<7 | 14 | 30>(14);
  const [open, setOpen] = useState(false);
  const [micronutrientsOpen, setMicronutrientsOpen] = useState(false);

  useEffect(() => {
    const to = format(new Date(), "yyyy-MM-dd");
    const from = format(subDays(new Date(), days - 1), "yyyy-MM-dd");
    setLoading(true);
    fetch(`/api/supplements-progress?from=${from}&to=${to}`, { cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then((d: SupplementsProgressResponse | null) => setData(d))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [days]);

  const dateRange: string[] = Array.from({ length: days }, (_, i) =>
    format(subDays(new Date(), days - 1 - i), "yyyy-MM-dd")
  );

  if (loading) {
    return (
      <div className="glass p-5 mb-4">
        <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>Chargement…</p>
      </div>
    );
  }

  const products = data?.products ?? [];
  const adherenceByDate = new Map((data?.adherence ?? []).map(a => [a.date, new Set(a.taken)]));
  const micronutrientSeries = data?.micronutrientSeries ?? {};
  const trackedCodes = Object.keys(micronutrientSeries) as MicronutrientCode[];
  const paused = new Set(data?.pausedDates ?? []);
  const activeDates = dateRange.filter(d => !paused.has(d));

  const aiNutrients = trackedCodes
    .map(code => {
      const info = microInfo(code);
      const series = micronutrientSeries[code] ?? [];
      if (series.length < 2) return null;
      return {
        label: info.label,
        avgAmount: Math.round(avg(series.map(s => s.amount)) * 10) / 10,
        unit: info.unit,
        rda: info.recommendedDailyIntake || 0,
      };
    })
    .filter((n): n is { label: string; avgAmount: number; unit: string; rda: number } => n !== null);

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }} className="glass p-5 mb-4">
      <button type="button" className="w-full flex items-center justify-between text-left" onClick={() => setOpen(v => !v)}
        aria-expanded={open} aria-controls="supplements-progress-content">
        <span className="flex items-center gap-1.5">
          <IconPill size={15} style={{ color: "var(--fiber)" }} />
          <span className="label-xs">Suppléments &amp; Vitamines</span>
        </span>
        {open ? <IconChevronUp size={15} style={{ color: "var(--text-muted)" }} /> : <IconChevronDown size={15} style={{ color: "var(--text-muted)" }} />}
      </button>

      {open && <div id="supplements-progress-content" className="pt-4">
      <div className="flex justify-end mb-4">
        <div className="flex gap-1 p-0.5 rounded-lg" style={{ background: "var(--layer-1)", border: "1px solid var(--border)" }}>
          {([7, 14, 30] as const).map(d => (
            <button key={d} onClick={() => setDays(d)} className="px-2.5 py-1 rounded-md text-[12px] font-medium transition-all"
              style={{ background: days === d ? "rgba(52,211,153,0.12)" : "transparent", color: days === d ? "var(--fiber)" : "var(--text-muted)", border: days === d ? "1px solid rgba(52,211,153,0.35)" : "1px solid transparent" }}>
              {d}J
            </button>
          ))}
        </div>
      </div>

      {/* ── Adherence per supplement ─────────────────────────────────── */}
      {products.length === 0 ? (
        <p className="text-[12px] py-4 text-center" style={{ color: "var(--text-muted)" }}>
          Aucun supplément configuré. Ajoute-en un dans Réglages.
        </p>
      ) : (
        <div className="space-y-3 mb-5">
          {paused.size > 0 && (
            <p className="text-[12px] mb-3" style={{ color: "var(--text-secondary)" }}>
              {paused.size} jour{paused.size > 1 ? "s" : ""} de pause non compté{paused.size > 1 ? "s" : ""} dans la régularité.
            </p>
          )}
          {products.map(product => {
            const expectedPerDay = FREQUENCY_PER_DAY[product.frequency] ?? 1;
            const daysTaken = activeDates.filter(d => adherenceByDate.get(d)?.has(product.id)).length;
            const pct = activeDates.length ? Math.round((daysTaken / activeDates.length) * 100) : 0;
            const color = activeDates.length === 0 ? "var(--text-muted)" : (pct >= 80 ? "var(--fiber)" : pct >= 50 ? "var(--carbs)" : "var(--danger)");

            return (
              <div key={product.id}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[12px] font-semibold" style={{ color: "var(--text-primary)" }}>
                    {product.name}
                  </span>
                  <span className="text-[12px] font-bold tabular-nums" style={{ color }}>
                    {activeDates.length === 0 ? "en pause" : `${daysTaken}/${activeDates.length}j (${pct}%)`}
                  </span>
                </div>
                {/* Mini habit-tracker dot grid */}
                <div className="flex gap-1 flex-wrap">
                  {dateRange.map(d => {
                    const taken = adherenceByDate.get(d)?.has(product.id) ?? false;
                    const isPausedDay = paused.has(d);
                    return (
                      <div
                        key={d}
                        title={isPausedDay ? `${d} (pause)` : d}
                        className="rounded-sm"
                        style={{
                          width: days > 14 ? 6 : 10,
                          height: days > 14 ? 6 : 10,
                          background: taken ? color : (isPausedDay ? "transparent" : "var(--layer-2)"),
                          border: isPausedDay && !taken ? "1px dashed var(--border-strong)" : "none",
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Micronutrient trends ────────────────────────────────────── */}
      {trackedCodes.length > 0 && (
        <div className="pt-4" style={{ borderTop: "1px solid var(--layer-2)" }}>
          <button type="button" className="w-full flex items-center justify-between text-left" onClick={() => setMicronutrientsOpen(v => !v)}
            aria-expanded={micronutrientsOpen} aria-controls="progress-micronutrients-content">
            <span className="flex items-center gap-1.5">
            <IconFlask size={13} style={{ color: "var(--text-muted)" }} />
            <span className="text-[12px] font-medium" style={{ color: "var(--text-muted)" }}>
              Micronutriments
            </span>
            </span>
            {micronutrientsOpen ? <IconChevronUp size={14} style={{ color: "var(--text-muted)" }} /> : <IconChevronDown size={14} style={{ color: "var(--text-muted)" }} />}
          </button>
          {micronutrientsOpen && <div id="progress-micronutrients-content" className="pt-3">
          <div className="grid grid-cols-2 gap-4">
            {trackedCodes.map(code => {
              const info = microInfo(code);
              const series = micronutrientSeries[code] ?? [];
              if (series.length < 2) return null;
              const rda = info.recommendedDailyIntake || 0;
              const chartData = series.map(p => ({
                label: format(new Date(p.date), "d/M", { locale: fr }),
                value: p.amount,
              }));
              const avgVal = Math.round(avg(series.map(s => s.amount)));
              const isOk = rda > 0 ? avgVal >= rda * 0.8 : true;

              return (
                <div key={code}>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: info.color }} />
                      <span className="text-[12px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                        {info.symbol}
                      </span>
                    </div>
                    <span className="text-[12px] font-bold tabular-nums" style={{ color: isOk ? "var(--fiber)" : "var(--danger)" }}>
                      {avgVal}{info.unit} moy.
                    </span>
                  </div>
                  {rda > 0 && (
                    <p className="text-[12px] mb-1" style={{ color: "var(--text-muted)" }}>
                      Apport recommandé : {rda}{info.unit}/j
                    </p>
                  )}
                  <ResponsiveContainer width="100%" height={64}>
                    <AreaChart data={chartData} margin={{ top: 2, right: 2, left: 2, bottom: 0 }}>
                      <defs>
                        <linearGradient id={`supp-grad-${code}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={info.color} stopOpacity={0.25} />
                          <stop offset="100%" stopColor={info.color} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="label" tick={false} axisLine={false} tickLine={false} />
                      {rda > 0 && <ReferenceLine y={rda} stroke={info.color} strokeDasharray="4 3" strokeOpacity={0.4} />}
                      <Tooltip content={({ active, payload, label }) => {
                        if (!active || !payload?.length) return null;
                        return (
                          <div className="px-2.5 py-1.5 rounded-lg text-[12px]"
                            style={{ background: "var(--surface-hover)", border: "1px solid var(--border)" }}>
                            <p style={{ color: "var(--text-muted)" }}>{label}</p>
                            <p style={{ color: info.color }}>{payload[0].value}{info.unit}</p>
                          </div>
                        );
                      }} />
                      <Area type="monotone" dataKey="value" stroke={info.color} strokeWidth={2}
                        fill={`url(#supp-grad-${code})`}
                        dot={{ r: 3, fill: info.color, stroke: "var(--bg)", strokeWidth: 1.5 }}
                        activeDot={{ r: 4.5 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              );
            })}
          </div>
          </div>}
        </div>
      )}

      {aiNutrients.length > 0 && (
        <div className="pt-4 mt-4" style={{ borderTop: "1px solid var(--layer-2)" }}>
          <AIInsightBox
            key={days}
            type="micronutrients"
            data={{ days, nutrients: aiNutrients }}
            label={`Analyse micronutriments (${days}j)`}
          />
        </div>
      )}
      </div>}
    </motion.div>
  );
}
