import Glyph from "@/app/components/Glyph";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  IconUser, IconHeart, IconBarbell, IconLeaf, IconDroplet, IconShoe, IconMoon, IconFlame,
  IconArrowDown, IconArrowUp, IconMinus, IconAlertCircle,
} from "@tabler/icons-react";
import { format as dateFnsFormat, parseISO } from "date-fns";
import type { ReportData, DayNutrition, DayActivity } from "@/app/lib/report-builder";
import { MEASUREMENT_FIELDS, MEASUREMENT_LABELS } from "@/app/lib/measurement-fields";

const AXIS_LABEL: Record<string, string> = {
  amaigrissement: "Amaigrissement", fatigue: "Fatigue", teint: "Teint", hydratation: "Hydratation",
};

// ─── Tiny SVG bar chart ───────────────────────────────────────────────────────

function MiniBarChart({
  data, color, height = 48, maxOverride,
}: {
  data: { val: number | null; label: string }[];
  color: string;
  height?: number;
  maxOverride?: number;
}) {
  const vals  = data.map(d => d.val ?? 0);
  const maxV  = maxOverride ?? Math.max(...vals, 1);
  const W     = 100;
  const H     = height;
  const barW  = Math.max(1, W / data.length - 1);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" preserveAspectRatio="none" style={{ display: "block" }}>
      {data.map((d, i) => {
        const h = d.val ? Math.max(2, (d.val / maxV) * H) : 0;
        const x = i * (W / data.length);
        return (
          <rect
            key={i}
            x={x + 0.5}
            y={H - h}
            width={Math.max(barW - 0.5, 0.5)}
            height={h}
            fill={d.val ? color : "transparent"}
            rx={1}
          />
        );
      })}
    </svg>
  );
}

// ─── Macro donut ──────────────────────────────────────────────────────────────

function MacroDonut({ p, c, f }: { p: number; c: number; f: number }) {
  const total = p + c + f || 1;
  const pPct  = p / total;
  const cPct  = c / total;
  const fPct  = f / total;

  const R = 28;
  const cx = 36;
  const cy = 36;
  const circumference = 2 * Math.PI * R;

  const segments = [
    { pct: pPct, color: "var(--protein)", label: "P" },
    { pct: cPct, color: "var(--carbs)", label: "G" },
    { pct: fPct, color: "var(--fat)", label: "L" },
  ];

  let offset = 0;
  return (
    <svg viewBox="0 0 72 72" width="72" height="72">
      {segments.map(({ pct, color, label }) => {
        const dash   = pct * circumference;
        const gap    = circumference - dash;
        const rotate = offset * 360 - 90;
        offset      += pct;
        return (
          <circle
            key={label}
            cx={cx} cy={cy} r={R}
            fill="none"
            stroke={color}
            strokeWidth={8}
            strokeDasharray={`${dash} ${gap}`}
            transform={`rotate(${rotate} ${cx} ${cy})`}
          />
        );
      })}
      <circle cx={cx} cy={cy} r={20} fill="transparent" />
    </svg>
  );
}

// ─── Goal ring ────────────────────────────────────────────────────────────────

function GoalRing({ pct, color, size = 44 }: { pct: number; color: string; size?: number }) {
  const R   = size / 2 - 5;
  const c   = 2 * Math.PI * R;
  const p   = Math.min(pct / 100, 1);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="flex-shrink-0">
      <circle cx={size / 2} cy={size / 2} r={R} fill="none" stroke="var(--layer-3)" strokeWidth={4} />
      <circle
        cx={size / 2} cy={size / 2} r={R}
        fill="none"
        stroke={color}
        strokeWidth={4}
        strokeDasharray={`${p * c} ${c}`}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

// ─── Horizontal bar (distribution / % AJR / adherence) ───────────────────────

function HBarRow({
  label, sub, pct, color, valueLabel,
}: {
  label: string; sub?: string; pct: number; color: string; valueLabel: string;
}) {
  const width = Math.max(2, Math.min(100, pct));
  return (
    <div className="mb-2.5">
      <div className="flex items-center justify-between mb-1">
        <span className="text-[12px] font-medium" style={{ color: "var(--text-secondary)" }}>{label}</span>
        <span className="text-[12px] font-semibold" style={{ color }}>{valueLabel}</span>
      </div>
      <div className="rounded-full overflow-hidden" style={{ height: 6, background: "var(--layer-2)" }}>
        <div style={{ width: `${width}%`, height: "100%", background: color, borderRadius: 999 }} />
      </div>
      {sub && <p className="text-[12px] mt-0.5" style={{ color: "var(--text-muted)" }}>{sub}</p>}
    </div>
  );
}

// ─── Mini line chart (trend across days, e.g. weight) ────────────────────────

function MiniLineChart({
  points, color, height = 70, minMax, dots = true,
}: {
  points: { date: string; value: number }[];
  color: string;
  height?: number;
  minMax?: [number, number];
  dots?: boolean;
}) {
  if (points.length < 2) return null;
  const W = 100;
  const H = height;
  const vals = points.map(p => p.value);
  const min = minMax ? minMax[0] : Math.min(...vals);
  const max = minMax ? minMax[1] : Math.max(...vals);
  const range = max - min || 1;
  const pad = 6;

  const coords = points.map((p, i) => {
    const x = (i / (points.length - 1)) * W;
    const y = pad + (1 - (p.value - min) / range) * (H - pad * 2);
    return { x, y };
  });
  const path = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(2)},${c.y.toFixed(2)}`).join(" ");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" preserveAspectRatio="none" style={{ display: "block" }}>
      <path d={path} fill="none" stroke={color} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      {dots && coords.map((c, i) => (
        <circle key={i} cx={c.x} cy={c.y} r={1.6} fill={color} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

// ─── Y-axis scale column (3 ticks: max / mid / min) — used alongside bar/line charts ────

function YAxisScale({ max, mid, min, height, unit = "" }: { max: number; mid: number; min: number; height: number; unit?: string }) {
  const fmt = (v: number) => (Number.isInteger(v) ? v : Math.round(v * 10) / 10).toLocaleString("fr-FR");
  return (
    <div className="flex flex-col justify-between text-right flex-shrink-0" style={{ height, width: 30 }}>
      <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{fmt(max)}{unit}</span>
      <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{fmt(mid)}{unit}</span>
      <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{fmt(min)}{unit}</span>
    </div>
  );
}

// ─── Trend chart card (bigger, with legend + value labels — mirrors the calories chart) ─

function TrendChartCard({
  title, series, from, to, unit = "",
}: {
  title: string;
  series: { points: { date: string; value: number }[]; color: string; label: string }[];
  from: string;
  to: string;
  unit?: string;
}) {
  const allVals = series.flatMap(s => s.points.map(p => p.value));
  if (allVals.length < 2) return null;
  const min = Math.min(...allVals);
  const max = Math.max(...allVals);
  const margin = (max - min) * 0.15 || 1;
  const scaleMin = min - margin;
  const scaleMax = max + margin;
  const scaleMid = (scaleMin + scaleMax) / 2;
  const minMax: [number, number] = [scaleMin, scaleMax];
  const fmt = (v: number) => Math.round(v * 10) / 10;

  return (
    <div className="mb-4">
      <div className="flex items-center justify-between mb-2">
        <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>{title}</p>
        <div className="flex items-center gap-3">
          {series.map(s => (
            <div key={s.label} className="flex items-center gap-1">
              <div className="w-2 h-2 rounded-full" style={{ background: s.color }} />
              <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{s.label}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="flex gap-1.5">
        {/* Y-axis scale */}
        <div className="flex flex-col justify-between text-right flex-shrink-0" style={{ height: 90, width: 26 }}>
          <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{fmt(scaleMax)}{unit}</span>
          <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{fmt(scaleMid)}{unit}</span>
          <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{fmt(scaleMin)}{unit}</span>
        </div>
        <div className="relative rounded-xl overflow-hidden flex-1" style={{ height: 90, background: "var(--layer-1)", border: "1px solid var(--border)" }}>
          {/* Gridlines */}
          <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
            <div style={{ borderTop: "1px dashed var(--border)" }} />
            <div style={{ borderTop: "1px dashed var(--border)" }} />
            <div style={{ borderTop: "1px dashed var(--border)" }} />
          </div>
          {series.map(s => (
            <div key={s.label} className="absolute inset-0 px-2 pt-2">
              <MiniLineChart points={s.points} color={s.color} height={70} minMax={minMax} />
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between mt-1.5" style={{ paddingLeft: 30 }}>
        <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{fmtDate(from)}</span>
        <div className="flex items-center gap-3">
          {series.map(s => {
            const first = s.points[0]?.value;
            const last  = s.points[s.points.length - 1]?.value;
            return (
              <span key={s.label} className="text-[12px] font-medium" style={{ color: s.color }}>
                {first}{unit} → {last}{unit}
              </span>
            );
          })}
        </div>
        <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{fmtDate(to)}</span>
      </div>
    </div>
  );
}

// ─── Score badge ─────────────────────────────────────────────────────────────

export function score(pct: number) {
  if (pct >= 90) return { label: "Excellent", color: "var(--fiber)", bg: "rgba(52,211,153,0.12)", border: "rgba(52,211,153,0.3)" };
  if (pct >= 70) return { label: "Bon",        color: "var(--fat)", bg: "rgba(96,165,250,0.12)", border: "rgba(96,165,250,0.3)" };
  if (pct >= 50) return { label: "Passable",   color: "var(--carbs)", bg: "rgba(251,191,36,0.12)", border: "rgba(251,191,36,0.3)" };
  return               { label: "À améliorer", color: "var(--danger)", bg: "rgba(248,113,113,0.12)", border: "rgba(248,113,113,0.3)" };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmtDate(d: string) {
  return format(new Date(d + "T12:00:00"), "d MMM yyyy", { locale: fr });
}
function fmtN(n: number | null, unit = "", dec = 0) {
  if (n === null || n === undefined) return "—";
  return dec ? n.toFixed(dec) + unit : Math.round(n) + unit;
}

// ─── Report sections ─────────────────────────────────────────────────────────

function SectionTitle({ icon, title, color }: { icon: string; title: string; color: string }) {
  return (
    <div className="flex items-center gap-3 mb-4 pb-3 report-section-title"
      style={{ borderBottom: `2px solid color-mix(in srgb, ${color} 20%, transparent)` }}>
      <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
        style={{ background: `color-mix(in srgb, ${color} 9%, transparent)` }}>
        <span className="text-[15px]"><Glyph name={icon} /></span>
      </div>
      <h2 className="text-[15px] font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
        {title}
      </h2>
      <div className="flex-1 h-px ml-2" style={{ background: `color-mix(in srgb, ${color} 13%, transparent)` }} />
    </div>
  );
}

function KpiCard({
  icon, label, value, unit, sub, color, pct,
}: {
  icon: React.ReactNode; label: string; value: string; unit?: string;
  sub?: string; color: string; pct?: number;
}) {
  return (
    <div className="glass p-3.5 flex items-start gap-3 report-card">
      <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
        style={{ background: `color-mix(in srgb, ${color} 9%, transparent)` }}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[12px] font-medium uppercase tracking-wider mb-0.5"
          style={{ color: "var(--text-muted)" }}>{label}</p>
        <p className="text-[18px] font-bold leading-none" style={{ color }}>
          {value}{unit && <span className="text-[12px] font-normal ml-0.5" style={{ color: "var(--text-muted)" }}>{unit}</span>}
        </p>
        {sub && <p className="text-[12px] mt-0.5" style={{ color: "var(--text-muted)" }}>{sub}</p>}
      </div>
      {pct !== undefined && <GoalRing pct={pct} color={color} size={36} />}
    </div>
  );
}

// ─── Main document (shared by the interactive report view and the print/PDF pipeline) ─

export default function ReportDocument({ data }: { data: ReportData }) {
  return (
    <div>
      {/* ═══════════════════════════════════════════════════════════
          COVER PAGE
      ═══════════════════════════════════════════════════════════ */}
      <div className="report-cover mb-6 rounded-2xl overflow-hidden"
        style={{ background: "linear-gradient(135deg,rgba(249,115,22,0.12),rgba(167,139,250,0.12),rgba(96,165,250,0.08))", border: "1px solid var(--border)" }}>

        {/* Top accent bar */}
        <div style={{ height: 4, background: "linear-gradient(90deg,var(--calories),var(--protein),var(--fat))" }} />

        <div className="p-6 md:p-8">
          {/* Logo + title */}
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: "linear-gradient(135deg,var(--calories),#fb923c)" }}>
              <span className="text-[18px]"><Glyph name="carrot" /></span>
            </div>
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-widest" style={{ color: "var(--calories)" }}>NutriTracker</p>
              <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>Rapport de santé personnel</p>
            </div>
          </div>

          {/* User identity */}
          <div className="flex items-center gap-4 mb-8">
            {data.profile.photoUrl ? (
              <img src={data.profile.photoUrl} alt="avatar"
                className="w-16 h-16 rounded-full object-cover flex-shrink-0"
                style={{ border: "2px solid rgba(249,115,22,0.4)" }} />
            ) : (
              <div className="w-16 h-16 rounded-full flex items-center justify-center flex-shrink-0"
                style={{ background: "rgba(249,115,22,0.15)", border: "2px solid rgba(249,115,22,0.3)" }}>
                <IconUser size={28} style={{ color: "var(--calories)" }} />
              </div>
            )}
            <div>
              <h1 className="text-[22px] font-bold tracking-tight" style={{ color: "var(--text-primary)" }}>
                {data.profile.displayName}
              </h1>
              <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>{data.profile.email}</p>
            </div>
          </div>

          {/* Period + meta */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { icon: "calendar", label: "Période analysée", value: `${fmtDate(data.meta.from)} → ${fmtDate(data.meta.to)}` },
              { icon: "chart-bar", label: "Durée",            value: `${data.meta.totalDays} jours calendaires` },
              ...(data.meta.pausedDays > 0 ? [{ icon: "leaf", label: "Pause", value: `${data.meta.pausedDays} jour${data.meta.pausedDays === 1 ? '' : 's'} hors moyennes` }] : []),
              { icon: "tools-kitchen-2", label: "Jours enregistrés (nutrition)", value: `${data.nutrition.daysLogged} jours` },
              { icon: "run", label: "Jours avec activité",           value: `${data.activity.daysWithData} jours` },
              { icon: "ruler", label: "Relevés de mensurations",       value: data.measurements.entriesCount ? `${data.measurements.entriesCount}` : "—" },
              { icon: "search", label: "Scans visage",                  value: `${data.faceScan.scansCount}` },
            ].map(({ icon, label, value }) => (
              <div key={label} className="glass p-3 rounded-xl">
                <p className="text-[12px] mb-1" style={{ color: "var(--text-muted)" }}><Glyph name={icon} /> {label}</p>
                <p className="text-[13px] font-semibold" style={{ color: "var(--text-primary)" }}>{value}</p>
              </div>
            ))}
          </div>

          <p className="text-[12px] mt-4 text-right" style={{ color: "var(--text-muted)" }}>
            Généré le {format(new Date(data.meta.generatedAt), "d MMMM yyyy 'à' HH:mm", { locale: fr })}
          </p>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════
          RÉSUMÉ EXÉCUTIF
      ═══════════════════════════════════════════════════════════ */}
      <div className="glass p-5 mb-5 report-page-break">
        <SectionTitle icon="clipboard" title="Résumé exécutif" color="var(--calories)" />

        <div className="grid grid-cols-2 gap-3 mb-4">
          <KpiCard
            icon={<IconFlame size={14} style={{ color: "var(--calories)" }} />}
            label="Calories moy / jour"
            value={fmtN(data.nutrition.avgCalories)}
            unit="kcal"
            sub={`Objectif : ${data.profile.goals.dailyCalories} kcal`}
            color="var(--calories)"
            pct={data.nutrition.pctCalGoal}
          />
          <KpiCard
            icon={<IconLeaf size={14} style={{ color: "var(--protein)" }} />}
            label="Protéines moy / jour"
            value={fmtN(data.nutrition.avgProteinG)}
            unit="g"
            sub={`Objectif : ${data.profile.goals.proteinGrams} g`}
            color="var(--protein)"
            pct={data.profile.goals.proteinGrams ? Math.round(data.nutrition.avgProteinG / data.profile.goals.proteinGrams * 100) : 0}
          />
          <KpiCard
            icon={<IconShoe size={14} style={{ color: "var(--fit-blue)" }} />}
            label="Pas moy / jour"
            value={data.activity.avgSteps ? data.activity.avgSteps.toLocaleString("fr-FR") : "—"}
            sub={`Objectif : ${data.profile.goals.stepsGoal.toLocaleString("fr-FR")}`}
            color="var(--fit-blue)"
            pct={data.activity.pctStepsGoal}
          />
          <KpiCard
            icon={<IconMoon size={14} style={{ color: "var(--fit-indigo)" }} />}
            label="Sommeil moy / nuit"
            value={fmtN(data.activity.avgSleepH, "h", 1)}
            sub={`Objectif : ${(data.profile.goals.sleepGoalMin / 60).toFixed(1)}h`}
            color="var(--fit-indigo)"
            pct={data.activity.pctSleepGoal}
          />
          <KpiCard
            icon={<IconHeart size={14} style={{ color: "var(--fit-red)" }} />}
            label="FC moyenne"
            value={fmtN(data.health.avgHR)}
            unit="bpm"
            sub={data.health.avgSys ? `Tension : ${data.health.avgSys}/${data.health.avgDia} mmHg` : "Pas de mesure"}
            color="var(--fit-red)"
          />
          <KpiCard
            icon={<IconDroplet size={14} style={{ color: "var(--fat)" }} />}
            label="Hydratation moy"
            value={fmtN(data.nutrition.avgWaterMl)}
            unit="mL"
            sub={`Objectif : ${data.profile.goals.waterMl} mL`}
            color="var(--fat)"
            pct={data.nutrition.pctWaterGoal}
          />
        </div>

        {/* Score globaux */}
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: "Nutrition",  pct: data.nutrition.pctCalGoal },
            { label: "Activité",   pct: data.activity.pctStepsGoal },
            { label: "Hydratation",pct: data.nutrition.pctWaterGoal },
          ].map(({ label, pct }) => {
            const s = score(pct);
            return (
              <div key={label} className="flex flex-col items-center gap-1 py-3 rounded-xl"
                style={{ background: s.bg, border: `1px solid ${s.border}` }}>
                <p className="text-[12px] font-medium uppercase tracking-wider" style={{ color: s.color }}>{label}</p>
                <p className="text-[16px] font-bold" style={{ color: s.color }}>{pct}%</p>
                <p className="text-[12px]" style={{ color: s.color }}>{s.label}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════
          NUTRITION
      ═══════════════════════════════════════════════════════════ */}
      <div className="glass p-5 mb-5">
        <SectionTitle icon="tools-kitchen-2" title="Nutrition" color="var(--calories)" />

        <div className="grid grid-cols-2 gap-4 mb-5">
          {/* Macro donut */}
          <div className="flex items-center gap-3">
            <MacroDonut
              p={data.nutrition.avgProteinG * 4}
              c={data.nutrition.avgCarbsG   * 4}
              f={data.nutrition.avgFatG      * 9}
            />
            <div className="space-y-1.5">
              {[
                { label: "Protéines", val: data.nutrition.avgProteinG, goal: data.profile.goals.proteinGrams, color: "var(--protein)", unit: "g" },
                { label: "Glucides",  val: data.nutrition.avgCarbsG,   goal: data.profile.goals.carbsGrams,   color: "var(--carbs)", unit: "g" },
                { label: "Lipides",   val: data.nutrition.avgFatG,     goal: data.profile.goals.fatGrams,     color: "var(--fat)", unit: "g" },
                { label: "Fibres",    val: data.nutrition.avgFiberG,   goal: data.profile.goals.fiberGrams,   color: "var(--fiber)", unit: "g" },
              ].map(({ label, val, goal, color, unit }) => (
                <div key={label} className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: color }} />
                  <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{label}</span>
                  <span className="text-[12px] font-semibold ml-auto" style={{ color }}>{val}{unit}</span>
                  <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>/{goal}{unit}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Water + fiber stats */}
          <div className="space-y-2">
            {[
              { icon: "droplet", label: "Eau / jour",     val: data.nutrition.avgWaterMl,  goal: data.profile.goals.waterMl,   unit: " mL",  color: "var(--fat)" },
              { icon: "leaf", label: "Fibres / jour",  val: data.nutrition.avgFiberG,   goal: data.profile.goals.fiberGrams, unit: " g",  color: "var(--fiber)" },
              { icon: "calendar", label: "Jours loggés",   val: data.nutrition.daysLogged,  goal: data.meta.totalDays - data.meta.pausedDays,          unit: " j",  color: "var(--calories)" },
            ].map(({ icon, label, val, goal, unit, color }) => (
              <div key={label} className="flex items-center justify-between px-3 py-2 rounded-xl"
                style={{ background: "var(--layer-1)", border: "1px solid var(--border)" }}>
                <div className="flex items-center gap-2">
                  <span className="text-[12px]"><Glyph name={icon} /></span>
                  <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{label}</span>
                </div>
                <span className="text-[12px] font-semibold" style={{ color }}>
                  {val}{unit} <span className="text-[12px] font-normal" style={{ color: "var(--text-muted)" }}>/{goal}{unit}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Fibres : jours sous la cible et principales sources */}
        {data.fiber && data.fiber.daysLogged > 0 && (
          <div className="mb-4 px-3 py-2.5 rounded-xl" style={{ background: "var(--layer-1)", border: "1px solid var(--border)" }}>
            <p className="text-[12px] font-semibold mb-1" style={{ color: "var(--fiber)" }}>Fibres</p>
            <p className="text-[12px]" style={{ color: "var(--text-secondary)" }}>
              {data.fiber.daysBelow} jour{data.fiber.daysBelow > 1 ? "s" : ""} sur {data.fiber.daysLogged} sous la cible de {data.fiber.targetG} g.
            </p>
            {data.fiber.topSources.length > 0 && (
              <p className="text-[12px] mt-1" style={{ color: "var(--text-muted)" }}>
                Principales sources : {data.fiber.topSources.map(s => `${s.name} (${s.fiberG} g)`).join(", ")}
              </p>
            )}
          </div>
        )}

        {/* Calories trend */}
        {data.nutrition.daily.length > 1 && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Évolution des calories
              </p>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1">
                  <div className="w-3 h-2 rounded" style={{ background: "var(--calories)" }} />
                  <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>Calories</span>
                </div>
                <div className="flex items-center gap-1">
                  <div className="w-3 h-px" style={{ background: "rgba(249,115,22,0.4)" }} />
                  <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>Objectif</span>
                </div>
              </div>
            </div>
            {(() => {
              const calMax = Math.max(data.profile.goals.dailyCalories * 1.3, ...data.nutrition.daily.map((d: DayNutrition) => d.calories));
              return (
                <div className="flex gap-1.5">
                  <YAxisScale max={calMax} mid={calMax / 2} min={0} height={70} unit=" kcal" />
                  <div className="relative rounded-xl overflow-hidden flex-1" style={{ height: 70, background: "var(--layer-1)", border: "1px solid var(--border)" }}>
                    <MiniBarChart
                      data={(data.nutrition.daily as DayNutrition[]).map(d => ({ val: d.calories, label: d.date }))}
                      color="var(--calories)"
                      height={70}
                      maxOverride={calMax}
                    />
                    {/* Goal line overlay */}
                    <div className="absolute inset-0 pointer-events-none">
                      <svg width="100%" height="100%" viewBox="0 0 100 70" preserveAspectRatio="none">
                        <line
                          x1="0" y1={70 - (data.profile.goals.dailyCalories / calMax) * 70}
                          x2="100" y2={70 - (data.profile.goals.dailyCalories / calMax) * 70}
                          stroke="rgba(249,115,22,0.4)" strokeWidth={0.8} strokeDasharray="3 2"
                        />
                      </svg>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════
          HABITUDES ALIMENTAIRES
      ═══════════════════════════════════════════════════════════ */}
      {data.reportSynthesis && (
        (data.reportSynthesis.bonnesHabitudes.length > 0 || data.reportSynthesis.mauvaisesHabitudes.length > 0
          || data.reportSynthesis.alimentsAFavoriser.length > 0 || data.reportSynthesis.alimentsAEviter.length > 0) && (
          <div className="glass p-5 mb-5 report-page-break">
            <SectionTitle icon="apple" title="Habitudes alimentaires" color="var(--ok)" />

            <div className="grid grid-cols-2 gap-3 mb-4">
              {data.reportSynthesis.bonnesHabitudes.length > 0 && (
                <div className="rounded-xl overflow-hidden" style={{ border: "1px solid rgba(52,211,153,0.25)" }}>
                  <div className="px-3 py-2" style={{ background: "rgba(52,211,153,0.08)", borderBottom: "1px solid rgba(52,211,153,0.15)" }}>
                    <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--fiber)" }}><Glyph name="thumb-up" /> Bonnes habitudes</p>
                  </div>
                  <div className="divide-y" style={{ borderColor: "rgba(52,211,153,0.15)" }}>
                    {data.reportSynthesis.bonnesHabitudes.map((h, i) => (
                      <p key={i} className="text-[12px] leading-relaxed px-3 py-2" style={{ color: "var(--text-secondary)" }}>{h}</p>
                    ))}
                  </div>
                </div>
              )}
              {data.reportSynthesis.mauvaisesHabitudes.length > 0 && (
                <div className="rounded-xl overflow-hidden" style={{ border: "1px solid rgba(248,113,113,0.25)" }}>
                  <div className="px-3 py-2" style={{ background: "rgba(248,113,113,0.08)", borderBottom: "1px solid rgba(248,113,113,0.15)" }}>
                    <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--danger)" }}><Glyph name="thumb-down" /> À corriger</p>
                  </div>
                  <div className="divide-y" style={{ borderColor: "rgba(248,113,113,0.15)" }}>
                    {data.reportSynthesis.mauvaisesHabitudes.map((h, i) => (
                      <p key={i} className="text-[12px] leading-relaxed px-3 py-2" style={{ color: "var(--text-secondary)" }}>{h}</p>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {data.reportSynthesis.alimentsAFavoriser.length > 0 && (
              <div className="rounded-xl overflow-hidden mb-3" style={{ border: "1px solid rgba(52,211,153,0.25)" }}>
                <div className="px-3 py-2" style={{ background: "rgba(52,211,153,0.08)", borderBottom: "1px solid rgba(52,211,153,0.15)" }}>
                  <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--fiber)" }}><Glyph name="circle-check" /> Aliments à favoriser</p>
                </div>
                <div className="divide-y" style={{ borderColor: "rgba(52,211,153,0.15)" }}>
                  {data.reportSynthesis.alimentsAFavoriser.map((f, i) => (
                    <div key={i} className="px-3 py-2 report-card">
                      <p className="text-[12px] font-medium" style={{ color: "var(--text-primary)" }}>{f.name}</p>
                      <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>{f.raison}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {data.reportSynthesis.alimentsAEviter.length > 0 && (
              <div className="rounded-xl overflow-hidden" style={{ border: "1px solid rgba(248,113,113,0.25)" }}>
                <div className="px-3 py-2" style={{ background: "rgba(248,113,113,0.08)", borderBottom: "1px solid rgba(248,113,113,0.15)" }}>
                  <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--danger)" }}><Glyph name="ban" /> Aliments à limiter / éviter</p>
                </div>
                <div className="divide-y" style={{ borderColor: "rgba(248,113,113,0.15)" }}>
                  {data.reportSynthesis.alimentsAEviter.map((f, i) => (
                    <div key={i} className="px-3 py-2 report-card">
                      <p className="text-[12px] font-medium" style={{ color: "var(--text-primary)" }}>{f.name}</p>
                      <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>{f.raison}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-[12px] mt-3 leading-relaxed" style={{ color: "var(--text-muted)", opacity: 0.7 }}>
              Analyse générée par IA à partir des aliments réellement enregistrés sur la période. Ne remplace pas un avis nutritionnel professionnel.
            </p>
          </div>
        )
      )}

      {/* ═══════════════════════════════════════════════════════════
          ACTIVITÉ PHYSIQUE
      ═══════════════════════════════════════════════════════════ */}
      <div className="glass p-5 mb-5 report-page-break">
        <SectionTitle icon="run" title="Activité physique" color="var(--fit-green)" />

        <div className="grid grid-cols-2 gap-3 mb-4">
          {[
            { icon: <IconShoe size={13} style={{ color: "var(--fit-blue)" }} />, label: "Pas / jour", val: data.activity.avgSteps ? data.activity.avgSteps.toLocaleString("fr-FR") : "—", sub: `/ ${data.profile.goals.stepsGoal.toLocaleString("fr-FR")}`, color: "var(--fit-blue)", pct: data.activity.pctStepsGoal },
            { icon: <IconMoon size={13} style={{ color: "var(--fit-indigo)" }} />,       label: "Sommeil",   val: fmtN(data.activity.avgSleepH, "h", 1),                                          sub: `/ ${(data.profile.goals.sleepGoalMin / 60).toFixed(1)}h`,    color: "var(--fit-indigo)", pct: data.activity.pctSleepGoal },
            { icon: <IconFlame size={13} style={{ color: "var(--fit-red)" }} />,       label: "Cal. brûlées", val: fmtN(data.activity.avgCaloriesBurned, " kcal"),                              sub: "moyenne / jour",                                             color: "var(--fit-red)" },
            { icon: <IconBarbell size={13} style={{ color: "var(--fit-green)" }} />,    label: "Séances",   val: String(data.activity.totalSessions),                                            sub: "sur la période",                                             color: "var(--fit-green)" },
          ].map(({ icon, label, val, sub, color, pct }) => (
            <KpiCard key={label} icon={icon} label={label} value={val} sub={sub} color={color} pct={pct} />
          ))}
        </div>

        {/* Steps trend */}
        {data.activity.daily.filter(d => d.steps !== null).length > 1 && (() => {
          const stepsMax = Math.max(data.profile.goals.stepsGoal * 1.3, ...data.activity.daily.map((d: DayActivity) => d.steps ?? 0));
          return (
            <div className="mb-4">
              <p className="text-[12px] font-semibold uppercase tracking-wider mb-2" style={{ color: "var(--text-muted)" }}>Évolution des pas</p>
              <div className="flex gap-1.5">
                <YAxisScale max={stepsMax} mid={stepsMax / 2} min={0} height={60} />
                <div className="rounded-xl overflow-hidden flex-1" style={{ height: 60, background: "var(--layer-1)", border: "1px solid var(--border)" }}>
                  <MiniBarChart
                    data={(data.activity.daily as DayActivity[]).map(d => ({ val: d.steps, label: d.date }))}
                    color="var(--fit-blue)"
                    height={60}
                    maxOverride={stepsMax}
                  />
                </div>
              </div>
            </div>
          );
        })()}

        {/* Sleep trend */}
        {data.activity.daily.filter(d => d.sleepMin !== null).length > 1 && (
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-wider mb-2" style={{ color: "var(--text-muted)" }}>Évolution du sommeil</p>
            <div className="flex gap-1.5">
              <YAxisScale max={12} mid={6} min={0} height={50} unit="h" />
              <div className="rounded-xl overflow-hidden flex-1" style={{ height: 50, background: "var(--layer-1)", border: "1px solid var(--border)" }}>
                <MiniBarChart
                  data={(data.activity.daily as DayActivity[]).map(d => ({ val: d.sleepMin ? d.sleepMin / 60 : null, label: d.date }))}
                  color="var(--fit-indigo)"
                  height={50}
                  maxOverride={12}
                />
              </div>
            </div>
            <div className="flex justify-between mt-1" style={{ paddingLeft: 34 }}>
              <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{fmtDate(data.meta.from)}</span>
              <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{fmtDate(data.meta.to)}</span>
            </div>
          </div>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════
          MICRONUTRIMENTS & SUPPLÉMENTS
      ═══════════════════════════════════════════════════════════ */}
      <div className="glass p-5 mb-5 report-page-break">
        <SectionTitle icon="pill" title="Micronutriments & Suppléments" color="var(--protein)" />

        {/* KPIs */}
        <div className="grid grid-cols-3 gap-2 mb-4">
          {[
            { label: "Observance globale", val: `${data.supplements.overallAdherencePct}%`, color: score(data.supplements.overallAdherencePct).color },
            { label: "Produits suivis",     val: String(data.supplements.productsCount),      color: "var(--protein)" },
            { label: "Prises enregistrées", val: String(data.supplements.totalIntakes),        color: "var(--protein)" },
          ].map(({ label, val, color }) => (
            <div key={label} className="flex flex-col items-center gap-1 py-3 rounded-xl"
              style={{ background: `color-mix(in srgb, ${color} 8%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 25%, transparent)` }}>
              <p className="text-[12px] font-medium uppercase tracking-wider text-center px-1" style={{ color }}>{label}</p>
              <p className="text-[16px] font-bold" style={{ color }}>{val}</p>
            </div>
          ))}
        </div>

        {/* Adherence bar chart */}
        {data.supplements.perProduct.length > 0 && (
          <div className="glass p-3.5 rounded-xl mb-4">
            <p className="text-[12px] font-semibold uppercase tracking-wider mb-3" style={{ color: "var(--text-muted)" }}>
              Observance par complément (%)
            </p>
            {data.supplements.perProduct.map(row => (
              <HBarRow key={row.id}
                label={row.name}
                pct={row.adherencePct}
                color={score(row.adherencePct).color}
                valueLabel={`${row.adherencePct}%`}
              />
            ))}
          </div>
        )}

        {/* Adherence table */}
        {data.supplements.perProduct.length > 0 && (
          <div className="rounded-xl overflow-hidden mb-5" style={{ border: "1px solid var(--border)" }}>
            <div className="px-3 py-2.5" style={{ background: "var(--layer-1)", borderBottom: "1px solid var(--border)" }}>
              <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Observance par complément
              </p>
            </div>
            <div className="divide-y" style={{ borderColor: "var(--border)" }}>
              {data.supplements.perProduct.map(row => {
                const FREQ_LABEL: Record<string, string> = { once: "1×/j", twice: "2×/j", thrice: "3×/j", four_times: "4×/j" };
                const s = score(row.adherencePct);
                return (
                  <div key={row.id} className="flex items-center justify-between px-3 py-2.5 report-card">
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium truncate" style={{ color: "var(--text-primary)" }}>{row.name}</p>
                      <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                        {FREQ_LABEL[row.frequency] ?? row.frequency} · {row.actualTotal}/{row.expectedTotal} prises · {row.daysMissed} j manqué{row.daysMissed > 1 ? "s" : ""}
                      </p>
                    </div>
                    <span className="text-[12px] font-bold px-2 py-1 rounded-full flex-shrink-0"
                      style={{ background: s.bg, color: s.color, border: `1px solid ${s.border}` }}>
                      {row.adherencePct}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Micronutrient % AJR bar chart */}
        {data.micronutrients.perNutrient.length > 0 && (
          <div className="glass p-3.5 rounded-xl mb-4">
            <p className="text-[12px] font-semibold uppercase tracking-wider mb-3" style={{ color: "var(--text-muted)" }}>
              Répartition des apports (% AJR)
            </p>
            {data.micronutrients.perNutrient.map(n => {
              const barColor = n.status === "carence" ? "var(--danger)" : n.status === "exces" ? "var(--carbs)" : "var(--fiber)";
              return (
                <HBarRow key={n.code}
                  label={n.label}
                  pct={n.pctRda ?? 0}
                  color={barColor}
                  valueLabel={n.pctRda !== null ? `${n.pctRda}%` : "—"}
                />
              );
            })}
          </div>
        )}

        {/* Micronutrient status table */}
        {data.micronutrients.perNutrient.length > 0 && (
          <div className="rounded-xl overflow-hidden" style={{ border: "1px solid var(--border)" }}>
            <div className="px-3 py-2.5 flex items-center justify-between" style={{ background: "var(--layer-1)", borderBottom: "1px solid var(--border)" }}>
              <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                Apports micronutriments (suppléments) vs AJR
              </p>
              <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                {data.micronutrients.daysLogged} jours suivis
              </span>
            </div>
            <div className="divide-y" style={{ borderColor: "var(--border)" }}>
              {data.micronutrients.perNutrient.map(n => {
                const STATUS_CFG: Record<string, { label: string; color: string; bg: string; border: string }> = {
                  carence: { label: "Carence",  color: "var(--danger)", bg: "rgba(248,113,113,0.1)", border: "rgba(248,113,113,0.3)" },
                  ok:      { label: "OK",       color: "var(--fiber)", bg: "rgba(52,211,153,0.1)",  border: "rgba(52,211,153,0.3)" },
                  exces:   { label: "Excès",    color: "var(--carbs)", bg: "rgba(251,191,36,0.1)",  border: "rgba(251,191,36,0.3)" },
                  inconnu: { label: "—",        color: "var(--text-muted)", bg: "var(--layer-1)", border: "var(--border)" },
                };
                const cfg = STATUS_CFG[n.status];
                return (
                  <div key={n.code} className="flex items-center justify-between px-3 py-2 report-card">
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium" style={{ color: "var(--text-primary)" }}>{n.label}</p>
                      <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                        {n.avgPerDay}{n.unit}/j moy. {n.rda ? `· AJR ${n.rda}${n.unit}` : ""} {n.pctRda !== null ? `· ${n.pctRda}% AJR` : ""}
                      </p>
                    </div>
                    <span className="text-[12px] font-semibold px-2 py-0.5 rounded-full flex-shrink-0"
                      style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}` }}>
                      {cfg.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {data.supplements.perProduct.length === 0 && data.micronutrients.perNutrient.length === 0 && (
          <p className="text-[12px] text-center py-4" style={{ color: "var(--text-muted)" }}>
            Aucune donnée de supplément ou micronutriment sur cette période.
          </p>
        )}

        {data.micronutrients.deficiencies.length > 0 && (
          <div className="mt-4 flex items-start gap-2.5 px-3 py-2.5 rounded-xl"
            style={{ background: "rgba(248,113,113,0.08)", border: "1px solid rgba(248,113,113,0.3)" }}>
            <IconAlertCircle size={14} style={{ color: "var(--danger)", flexShrink: 0, marginTop: 2 }} />
            <p className="text-[12px] leading-relaxed" style={{ color: "var(--danger)" }}>
              Carences potentielles détectées sur : {data.micronutrients.deficiencies.map(d => d.label).join(", ")}.
            </p>
          </div>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════
          SANTÉ & VITAUX
      ═══════════════════════════════════════════════════════════ */}
      <div className="glass p-5 mb-5">
        <SectionTitle icon="heart" title="Santé & Constantes vitales" color="var(--fit-red)" />

        {/* Weight */}
        {(data.health.weightStart || data.health.weightEnd) && (
          <div className="glass p-4 mb-4 rounded-xl">
            <p className="text-[12px] font-semibold uppercase tracking-wider mb-3" style={{ color: "var(--text-muted)" }}>
              <Glyph name="scale" /> Évolution du poids
            </p>
            <div className="flex items-center justify-between">
              <div className="text-center">
                <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>Début</p>
                <p className="text-[20px] font-bold" style={{ color: "var(--text-primary)" }}>
                  {fmtN(data.health.weightStart, " kg", 1)}
                </p>
              </div>
              <div className="flex-1 flex items-center justify-center gap-2 px-4">
                <div className="h-px flex-1" style={{ background: "var(--border)" }} />
                {data.health.weightDelta !== null && (
                  <div className="flex items-center gap-1 px-2 py-1 rounded-full"
                    style={{
                      background: data.health.weightDelta < 0 ? "rgba(52,211,153,0.1)" : data.health.weightDelta > 0 ? "rgba(248,113,113,0.1)" : "var(--layer-2)",
                      border: `1px solid ${data.health.weightDelta < 0 ? "rgba(52,211,153,0.3)" : data.health.weightDelta > 0 ? "rgba(248,113,113,0.3)" : "var(--border)"}`,
                    }}>
                    {data.health.weightDelta < 0 ? <IconArrowDown size={11} style={{ color: "var(--fiber)" }} /> :
                     data.health.weightDelta > 0 ? <IconArrowUp size={11} style={{ color: "var(--danger)" }} /> :
                     <IconMinus size={11} style={{ color: "var(--text-muted)" }} />}
                    <span className="text-[12px] font-semibold"
                      style={{ color: data.health.weightDelta < 0 ? "var(--fiber)" : data.health.weightDelta > 0 ? "var(--danger)" : "var(--text-muted)" }}>
                      {data.health.weightDelta > 0 ? "+" : ""}{data.health.weightDelta} kg
                    </span>
                  </div>
                )}
                <div className="h-px flex-1" style={{ background: "var(--border)" }} />
              </div>
              <div className="text-center">
                <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>Fin</p>
                <p className="text-[20px] font-bold" style={{ color: "var(--text-primary)" }}>
                  {fmtN(data.health.weightEnd, " kg", 1)}
                </p>
              </div>
            </div>
            {(() => {
              const weightPoints = data.health.daily
                .filter(d => d.weightKg !== null)
                .map(d => ({ date: d.date, value: d.weightKg as number }));
              if (weightPoints.length < 2) return null;
              return (
                <div className="mt-3 pt-3" style={{ borderTop: "1px solid var(--border)" }}>
                  <TrendChartCard
                    title="Évolution du poids"
                    unit="kg"
                    from={weightPoints[0].date}
                    to={weightPoints[weightPoints.length - 1].date}
                    series={[{ points: weightPoints, color: "var(--weight)", label: "Poids" }]}
                  />
                </div>
              );
            })()}
            {data.profile.goals.targetWeightKg && (
              <div className="mt-3 pt-3 flex items-center justify-between" style={{ borderTop: "1px solid var(--border)" }}>
                <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>Objectif</span>
                <span className="text-[12px] font-semibold" style={{ color: "var(--weight)" }}>
                  {data.profile.goals.targetWeightKg} kg
                  {data.health.weightEnd && (
                    <span className="text-[12px] font-normal ml-1.5" style={{ color: "var(--text-muted)" }}>
                      (encore {Math.abs(Math.round((data.health.weightEnd - data.profile.goals.targetWeightKg) * 10) / 10)} kg)
                    </span>
                  )}
                </span>
              </div>
            )}
            {data.health.bodyFatEnd && (
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>% masse grasse</span>
                <span className="text-[12px] font-semibold" style={{ color: "var(--calories)" }}>{data.health.bodyFatEnd}%</span>
              </div>
            )}
            {data.health.fatMassEnd && (
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>Masse grasse</span>
                <span className="text-[12px] font-semibold" style={{ color: "var(--danger)" }}>{data.health.fatMassEnd} kg</span>
              </div>
            )}
            {data.health.visceralFatEnd !== null && (
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>Indice de graisse viscérale (Withings)</span>
                <span className="text-[12px] font-semibold" style={{ color: "var(--weight)" }}>
                  {data.health.visceralFatStart !== null && data.health.visceralFatStart !== data.health.visceralFatEnd
                    ? `${data.health.visceralFatStart} → ${data.health.visceralFatEnd}`
                    : data.health.visceralFatEnd}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Mensurations */}
        {data.measurements.latest && (
          <div className="glass p-4 mb-4 rounded-xl">
            <p className="text-[12px] font-semibold uppercase tracking-wider mb-3" style={{ color: "var(--text-muted)" }}>
              <Glyph name="ruler" /> Mensurations {data.measurements.entriesCount > 1 ? `(${data.measurements.first?.month} → ${data.measurements.latest?.month})` : `(${data.measurements.latest.month})`}
            </p>
            <div className="space-y-1.5">
              {MEASUREMENT_FIELDS.map(key => {
                const latestVal = data.measurements.latest?.[key];
                if (latestVal == null) return null;
                const delta = data.measurements.delta?.[key];
                return (
                  <div key={key} className="flex items-center justify-between">
                    <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>{MEASUREMENT_LABELS[key]}</span>
                    <span className="text-[12px] font-semibold flex items-center gap-1.5" style={{ color: "var(--text-primary)" }}>
                      {latestVal} cm
                      {delta != null && delta !== 0 && (
                        <span className="text-[12px] font-medium" style={{ color: delta < 0 ? "var(--fiber)" : "var(--danger)" }}>
                          ({delta > 0 ? "+" : ""}{delta})
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Vitals grid */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          {[
            { icon: "heart", label: "FC moyenne",   val: fmtN(data.health.avgHR, " bpm"),   color: "var(--fit-red)" },
            { icon: "droplet", label: "Tension moy",  val: data.health.avgSys ? `${data.health.avgSys}/${data.health.avgDia}` : "—", unit: "mmHg", color: "var(--danger)" },
            { icon: "wind", label: "SpO₂",         val: fmtN(data.health.latestSpO2, "%"),  color: "var(--fat)" },
          ].filter(v => v.val !== "—").map(({ icon, label, val, unit, color }) => (
            <div key={label} className="glass px-3 py-2.5 rounded-xl flex items-center gap-3">
              <span className="text-[14px]"><Glyph name={icon} /></span>
              <div>
                <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>{label}</p>
                <p className="text-[15px] font-bold" style={{ color }}>
                  {val}{unit && <span className="text-[12px] font-normal ml-0.5" style={{ color: "var(--text-muted)" }}>{unit}</span>}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Tension trend (systolique/diastolique) */}
        {(() => {
          const sysPoints = data.health.daily.filter(d => d.sys !== null).map(d => ({ date: d.date, value: d.sys as number }));
          const diaPoints = data.health.daily.filter(d => d.dia !== null).map(d => ({ date: d.date, value: d.dia as number }));
          if (sysPoints.length < 2) return null;
          return (
            <TrendChartCard
              title="Évolution de la tension (mmHg)"
              from={sysPoints[0].date}
              to={sysPoints[sysPoints.length - 1].date}
              series={[
                { points: sysPoints, color: "var(--danger)", label: "Systolique" },
                ...(diaPoints.length > 1 ? [{ points: diaPoints, color: "var(--carbs)", label: "Diastolique" }] : []),
              ]}
            />
          );
        })()}

        {/* HR trend */}
        {(() => {
          const hrPoints = data.health.daily.filter(d => d.hrAvg !== null).map(d => ({ date: d.date, value: d.hrAvg as number }));
          if (hrPoints.length < 2) return null;
          return (
            <TrendChartCard
              title="Évolution FC (bpm)"
              unit=" bpm"
              from={hrPoints[0].date}
              to={hrPoints[hrPoints.length - 1].date}
              series={[{ points: hrPoints, color: "var(--fit-red)", label: "FC" }]}
            />
          );
        })()}

        {/* Symptoms summary */}
        {data.health.symptomsTotal > 0 && (
          <div className="rounded-xl overflow-hidden mb-3" style={{ border: "1px solid var(--border)" }}>
            <div className="px-3 py-2.5 flex items-center justify-between" style={{ background: "var(--layer-1)", borderBottom: "1px solid var(--border)" }}>
              <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                <Glyph name="stethoscope" /> Symptômes enregistrés
              </p>
              <span className="text-[12px] px-2 py-0.5 rounded-full"
                style={{ background: "rgba(251,146,60,0.12)", color: "var(--calories)", border: "1px solid rgba(251,146,60,0.3)" }}>
                {data.health.symptomsTotal} occurrences
              </span>
            </div>
            <div className="divide-y" style={{ borderColor: "var(--border)" }}>
              {data.health.topSymptoms.map(s => (
                <div key={s.name} className="flex items-center justify-between px-3 py-2">
                  <div>
                    <p className="text-[12px] font-medium" style={{ color: "var(--text-primary)" }}>{s.name}</p>
                    <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>{s.category}</p>
                  </div>
                  <span className="text-[12px] font-semibold px-2 py-0.5 rounded-full"
                    style={{ background: "rgba(251,146,60,0.08)", color: "var(--calories)" }}>
                    ×{s.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Medications */}
        {data.health.medicationsTotal > 0 && (
          <div className="flex items-center justify-between px-3 py-2.5 rounded-xl"
            style={{ background: "rgba(192,132,252,0.07)", border: "1px solid rgba(192,132,252,0.2)" }}>
            <div className="flex items-center gap-2">
              <span className="text-[14px]"><Glyph name="pill" /></span>
              <p className="text-[12px]" style={{ color: "var(--text-secondary)" }}>Médicaments enregistrés</p>
            </div>
            <p className="text-[13px] font-semibold" style={{ color: "var(--accent)" }}>{data.health.medicationsTotal} prises</p>
          </div>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════
          GLYCÉMIE
      ═══════════════════════════════════════════════════════════ */}
      {data.glucose.enabled && data.glucose.daysWithData > 0 && (
        <div className="glass p-5 mb-5">
          <SectionTitle icon="droplet" title="Glycémie" color="var(--fat)" />

          <div className="grid grid-cols-3 gap-3 mb-4">
            <KpiCard icon={<span><Glyph name="chart-bar" /></span>} label="Moyenne" value={fmtN(data.glucose.avgMmol, "", 1)} unit="mmol/L" color="var(--fat)" />
            <KpiCard icon={<span><Glyph name="target" /></span>} label="Dans la cible" value={fmtN(data.glucose.timeInRangePct, "", 0)} unit="%"
              sub={`${data.glucose.targetMinMmol}–${data.glucose.targetMaxMmol} mmol/L`} color="var(--fiber)" />
            <KpiCard icon={<span><Glyph name="calendar" /></span>} label="Jours suivis" value={String(data.glucose.daysWithData)} color="var(--protein)" />
          </div>

          {data.glucose.daily.length >= 2 && (
            <TrendChartCard
              title="Moyenne quotidienne"
              unit=" mmol/L"
              from={data.glucose.daily[0].date}
              to={data.glucose.daily[data.glucose.daily.length - 1].date}
              series={[{
                points: data.glucose.daily.filter(d => d.avgMmol !== null).map(d => ({ date: d.date, value: d.avgMmol as number })),
                color: "var(--fat)", label: "Glycémie",
              }]}
            />
          )}

          {data.glucose.notableMeals.length > 0 && (
            <div className="mt-2">
              <p className="text-[12px] font-semibold uppercase tracking-wider mb-2" style={{ color: "var(--text-muted)" }}>
                Hausses post-prandiales notables
              </p>
              <div className="space-y-2">
                {data.glucose.notableMeals.map((m, i) => (
                  <div key={i} className="glass p-3 rounded-xl flex items-center justify-between">
                    <div>
                      <p className="text-[12px] font-medium" style={{ color: "var(--text-primary)" }}>
                        {m.meal} · {fmtDate(m.date)}
                      </p>
                      <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>{m.carbsG} g de glucides</p>
                    </div>
                    <p className="text-[13px] font-bold" style={{ color: "var(--danger)" }}>
                      {m.preMmol} → pic {m.peakMmol} mmol/L (+{m.deltaMmol} en {m.minutesToPeak} min)
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════
          HISTORIQUE DES SYMPTÔMES
      ═══════════════════════════════════════════════════════════ */}
      {data.health.symptomHistory.length > 0 && (
        <div className="glass p-5 mb-5 report-page-break">
          <SectionTitle icon="stethoscope" title="Historique des symptômes" color="var(--calories)" />

          <div className="space-y-4">
            {data.health.symptomHistory.map(day => {
              const SCAT_COLOR: Record<string, string> = {
                douleur: "var(--danger)", digestif: "#fb923c", respiratoire: "var(--fat)",
                general: "var(--carbs)", neurologique: "var(--protein)", cutane: "var(--fiber)",
              };
              const SCAT_ICON: Record<string, string> = {
                douleur: "bandage", digestif: "mood-sick", respiratoire: "lungs",
                general: "temperature", neurologique: "brain", cutane: "bandage",
              };
              const SEV_COLOR: Record<string, string> = {
                "léger": "var(--fiber)", "modéré": "var(--carbs)", "sévère": "var(--danger)",
              };
              const ALERT_CFG: Record<string, { color: string }> = {
                vert:   { color: "var(--fiber)" },
                orange: { color: "var(--carbs)" },
                rouge:  { color: "var(--danger)" },
              };
              return (
                <div key={day.date} className="report-card">
                  {/* Date header */}
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: "#fb923c" }} />
                    <p className="text-[12px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                      {dateFnsFormat(parseISO(day.date + "T12:00:00"), "EEEE d MMMM yyyy", { locale: fr })}
                    </p>
                    <div className="flex-1 h-px" style={{ background: "var(--border)" }} />
                    <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                      {day.symptoms.length} symptôme{day.symptoms.length > 1 ? "s" : ""}
                    </span>
                  </div>

                  {/* Symptom chips */}
                  <div className="flex flex-wrap gap-1.5 pl-3.5 mb-2">
                    {day.symptoms.map((s, i) => {
                      const catColor = SCAT_COLOR[s.category] ?? "#fb923c";
                      const sevColor = s.severity ? (SEV_COLOR[s.severity] ?? catColor) : catColor;
                      return (
                        <span key={i}
                          className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-medium"
                          style={{ background: `color-mix(in srgb, ${sevColor} 8%, transparent)`, border: `1px solid color-mix(in srgb, ${sevColor} 27%, transparent)`, color: sevColor }}>
                          <span><Glyph name={SCAT_ICON[s.category] ?? "stethoscope"} /></span>
                          {s.name}
                          {s.severity && <span style={{ opacity: 0.7 }}>· {s.severity}</span>}
                          {s.time && <span style={{ opacity: 0.5 }}>· {s.time}</span>}
                        </span>
                      );
                    })}
                  </div>

                  {/* AI synthesis badge */}
                  {day.synthesis && (() => {
                    const cfg = ALERT_CFG[day.synthesis.alertLevel] ?? ALERT_CFG.vert;
                    return (
                      <div className="flex items-start gap-2 pl-3.5 py-1.5 rounded-lg"
                        style={{ background: `color-mix(in srgb, ${cfg.color} 5%, transparent)`, border: `1px solid color-mix(in srgb, ${cfg.color} 19%, transparent)` }}>
                        <span className="text-[12px] flex-shrink-0"><Glyph name="circle-filled" style={{ color: cfg.color }} /></span>
                        <div>
                          <p className="text-[12px] font-semibold" style={{ color: cfg.color }}>
                            Nutri-IA-Med · {day.synthesis.alertLabel}
                          </p>
                          <p className="text-[12px] mt-0.5 leading-relaxed" style={{ color: "var(--text-muted)" }}>
                            {day.synthesis.summary}
                          </p>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════
          SCAN VISAGE
      ═══════════════════════════════════════════════════════════ */}
      {(data.faceScan.scansCount > 0 || data.faceScan.objective || data.faceScan.eye) && (
        <div className="glass p-4 mb-5">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2">
              <span className="text-[13px]"><Glyph name="search" /></span>
              <p className="text-[12px] font-bold" style={{ color: "var(--text-primary)" }}>Scan Visage</p>
              <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                {data.faceScan.scansCount} scan{data.faceScan.scansCount > 1 ? "s" : ""}
              </span>
            </div>
            {data.faceScan.delta && (
              <div className="flex items-center gap-2">
                {Object.entries(data.faceScan.delta).map(([axis, delta]) => (
                  <span key={axis} className="flex items-center gap-0.5 text-[12px] font-semibold"
                    style={{ color: delta < 0 ? "var(--fiber)" : delta > 0 ? "var(--danger)" : "var(--text-muted)" }}>
                    {delta < 0 ? <IconArrowDown size={10} /> : delta > 0 ? <IconArrowUp size={10} /> : <IconMinus size={10} />}
                    {AXIS_LABEL[axis]?.slice(0, 4) ?? axis}
                  </span>
                ))}
              </div>
            )}
          </div>
          <p className="text-[12px] leading-relaxed" style={{ color: "var(--text-muted)", opacity: 0.7 }}>
            Scores visuels indicatifs (1-5, non diagnostiques) — évolution du {data.faceScan.first ? fmtDate(data.faceScan.first.date) : "—"} au {data.faceScan.latest ? fmtDate(data.faceScan.latest.date) : "—"}.
          </p>
          {data.faceScan.objective && (
            <div className="mt-3 pt-3" style={{ borderTop: "1px solid var(--border)" }}>
              <p className="text-[12px] font-semibold mb-1" style={{ color: "var(--text-primary)" }}>
                Mesures objectives · {data.faceScan.objective.count} photos depuis le début
              </p>
              <p className="text-[12px] mb-1" style={{ color: "var(--text-secondary)" }}>
                Index du {fmtDate(data.faceScan.objective.latestDate)} (50 = ton habitude) : volume {data.faceScan.objective.indexes.volume ?? "—"} · fatigue {data.faceScan.objective.indexes.fatigue ?? "—"} · teint {data.faceScan.objective.indexes.teint ?? "—"}
              </p>
              {[...data.faceScan.objective.notable, ...data.faceScan.objective.trend].map((l) => (
                <p key={l} className="text-[12px]" style={{ color: "var(--text-muted)" }}>• {l}</p>
              ))}
            </div>
          )}
          {data.faceScan.eye && (
            <p className="text-[12px] mt-2" style={{ color: "var(--text-secondary)" }}>
              Œil ({data.faceScan.eye.count} scan{data.faceScan.eye.count > 1 ? "s" : ""}) : sécheresse {data.faceScan.eye.indexes.secheresse ?? "—"} · fatigue {data.faceScan.eye.indexes.fatigue ?? "—"} · coloration {data.faceScan.eye.indexes.coloration ?? "—"}
              {data.faceScan.eye.signals.map((s) => <span key={s} className="block" style={{ color: "var(--text-muted)" }}>• {s}</span>)}
            </p>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════
          PROPOSITIONS (quantités à ajuster, aliments à ajouter)
      ═══════════════════════════════════════════════════════════ */}
      {data.proposals?.length > 0 && (
        <div className="glass p-4 mb-5">
          <p className="text-[12px] font-bold mb-2" style={{ color: "var(--text-primary)" }}>Propositions pour la semaine</p>
          <ul className="space-y-1.5">
            {data.proposals.map((p) => (
              <li key={p.text} className="text-[12px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>• {p.text}</li>
            ))}
          </ul>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════
          SYNTHÈSE IA (dernière disponible)
      ═══════════════════════════════════════════════════════════ */}
      {data.latestSynthesis && (() => {
        const s = data.latestSynthesis;
        const ALERT_CFG: Record<string, { color: string; bg: string; border: string }> = {
          vert:   { color: "var(--fiber)", bg: "rgba(52,211,153,0.10)",  border: "rgba(52,211,153,0.3)" },
          orange: { color: "var(--carbs)", bg: "rgba(251,191,36,0.10)",  border: "rgba(251,191,36,0.3)" },
          rouge:  { color: "var(--danger)", bg: "rgba(248,113,113,0.10)", border: "rgba(248,113,113,0.3)" },
        };
        const cfg = ALERT_CFG[s.alertLevel] ?? ALERT_CFG.vert;
        return (
          <div className="glass p-5 mb-5">
            <SectionTitle icon="robot" title="Synthèse Nutri-IA-Med" color="var(--protein)" />

            {/* Alert badge */}
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl mb-4"
              style={{ background: cfg.bg, border: `1px solid ${cfg.border}` }}>
              <span className="text-[14px]"><Glyph name="circle-filled" style={{ color: cfg.color }} /></span>
              <span className="text-[13px] font-semibold" style={{ color: cfg.color }}>{s.alertLabel}</span>
              {s.generatedAt && (
                <span className="ml-auto text-[12px]" style={{ color: "var(--text-muted)" }}>
                  {dateFnsFormat(new Date(s.generatedAt), "d MMM yyyy", { locale: fr })}
                </span>
              )}
            </div>

            <p className="text-[12px] leading-relaxed mb-4" style={{ color: "var(--text-secondary)" }}>
              {s.summary}
            </p>

            {/* Sections */}
            <div className="space-y-2 mb-4">
              {[
                { icon: "heart", label: "Constantes",  text: s.vitaux,    show: true },
                { icon: "stethoscope", label: "Symptômes",   text: s.symptomes, show: !!s.symptomes },
                { icon: "salad", label: "Nutrition",   text: s.nutrition, show: true },
                { icon: "run", label: "Activité",    text: s.activite,  show: !!s.activite },
              ].filter(sec => sec.show).map(({ icon, label, text }) => (
                <div key={label}
                  className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl"
                  style={{ background: "rgba(167,139,250,0.05)", border: "1px solid rgba(167,139,250,0.15)" }}>
                  <span className="text-[13px] flex-shrink-0 mt-0.5"><Glyph name={icon} /></span>
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold uppercase tracking-wider mb-0.5" style={{ color: "var(--text-muted)" }}>{label}</p>
                    <p className="text-[12px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{text}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Recommendations */}
            {s.recommandations?.length > 0 && (
              <div className="rounded-xl overflow-hidden mb-3" style={{ border: "1px solid rgba(167,139,250,0.25)" }}>
                <div className="px-3 py-2" style={{ background: "rgba(167,139,250,0.08)", borderBottom: "1px solid rgba(167,139,250,0.15)" }}>
                  <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--protein)" }}>
                    <Glyph name="bulb" /> Recommandations
                  </p>
                </div>
                <div className="divide-y" style={{ borderColor: "rgba(167,139,250,0.15)" }}>
                  {s.recommandations.map((r, i) => (
                    <div key={i} className="flex items-start gap-2.5 px-3 py-2.5">
                      <span className="text-[12px] font-bold flex-shrink-0 mt-0.5" style={{ color: "var(--protein)" }}>{i + 1}</span>
                      <p className="text-[12px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{r}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {s.consulter && (
              <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl"
                style={{ background: "rgba(248,113,113,0.08)", border: "1px solid rgba(248,113,113,0.3)" }}>
                <IconAlertCircle size={14} style={{ color: "var(--danger)", flexShrink: 0, marginTop: 2 }} />
                <p className="text-[12px] leading-relaxed" style={{ color: "var(--danger)" }}>{s.consulter}</p>
              </div>
            )}
          </div>
        );
      })()}

      {/* ═══════════════════════════════════════════════════════════
          SYNTHÈSE & PLAN D'ACTION (période complète)
      ═══════════════════════════════════════════════════════════ */}
      {data.reportSynthesis && (
        <div className="glass p-5 mb-5 report-page-break">
          <SectionTitle icon="notes" title="Synthèse & plan d'action" color="var(--fiber)" />

          <p className="text-[12px] leading-relaxed mb-4" style={{ color: "var(--text-secondary)" }}>
            {data.reportSynthesis.resume}
          </p>
          {data.meta.pauseNote && (
            <p className="text-[12px] leading-relaxed mb-4" style={{ color: "var(--text-primary)" }}>
              {data.meta.pauseNote}
            </p>
          )}

          <div className="space-y-2 mb-4">
            <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl"
              style={{ background: "rgba(52,211,153,0.05)", border: "1px solid rgba(52,211,153,0.15)" }}>
              <span className="text-[13px] flex-shrink-0 mt-0.5"><Glyph name="repeat" /></span>
              <div className="min-w-0">
                <p className="text-[12px] font-semibold uppercase tracking-wider mb-0.5" style={{ color: "var(--text-muted)" }}>Habitudes observées</p>
                <p className="text-[12px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{data.reportSynthesis.habitudes}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5 px-3 py-2.5 rounded-xl"
              style={{ background: "rgba(96,165,250,0.05)", border: "1px solid rgba(96,165,250,0.15)" }}>
              <span className="text-[13px] flex-shrink-0 mt-0.5"><Glyph name="trending-up" /></span>
              <div className="min-w-0">
                <p className="text-[12px] font-semibold uppercase tracking-wider mb-0.5" style={{ color: "var(--text-muted)" }}>Évolution sur la période</p>
                <p className="text-[12px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{data.reportSynthesis.evolution}</p>
              </div>
            </div>
          </div>

          {data.reportSynthesis.defis.length > 0 && (
            <div className="rounded-xl overflow-hidden mb-3" style={{ border: "1px solid rgba(248,113,113,0.25)" }}>
              <div className="px-3 py-2" style={{ background: "rgba(248,113,113,0.08)", borderBottom: "1px solid rgba(248,113,113,0.15)" }}>
                <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--danger)" }}>
                  <Glyph name="alert-triangle" /> Défis identifiés
                </p>
              </div>
              <div className="divide-y" style={{ borderColor: "rgba(248,113,113,0.15)" }}>
                {data.reportSynthesis.defis.map((d, i) => (
                  <div key={i} className="flex items-start gap-2.5 px-3 py-2.5">
                    <span className="text-[12px] font-bold flex-shrink-0 mt-0.5" style={{ color: "var(--danger)" }}>{i + 1}</span>
                    <p className="text-[12px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{d}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {data.reportSynthesis.propositions.length > 0 && (
            <div className="rounded-xl overflow-hidden" style={{ border: "1px solid rgba(52,211,153,0.25)" }}>
              <div className="px-3 py-2" style={{ background: "rgba(52,211,153,0.08)", borderBottom: "1px solid rgba(52,211,153,0.15)" }}>
                <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: "var(--fiber)" }}>
                  <Glyph name="bulb" /> Propositions pour la prochaine période
                </p>
              </div>
              <div className="divide-y" style={{ borderColor: "rgba(52,211,153,0.15)" }}>
                {data.reportSynthesis.propositions.map((p, i) => (
                  <div key={i} className="flex items-start gap-2.5 px-3 py-2.5">
                    <span className="text-[12px] font-bold flex-shrink-0 mt-0.5" style={{ color: "var(--fiber)" }}>{i + 1}</span>
                    <p className="text-[12px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{p}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════
          FOOTER
      ═══════════════════════════════════════════════════════════ */}
      <div className="text-center py-6 space-y-1">
        <p className="text-[12px] font-medium" style={{ color: "var(--text-muted)" }}>NutriTracker · Rapport personnel de santé</p>
        <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>
          Généré le {format(new Date(data.meta.generatedAt), "d MMMM yyyy 'à' HH:mm", { locale: fr })} · Données confidentielles
        </p>
        <p className="text-[12px]" style={{ color: "var(--text-muted)", opacity: 0.6 }}>
          Ce rapport est indicatif et ne remplace pas un avis médical professionnel.
        </p>
      </div>
    </div>
  );
}
