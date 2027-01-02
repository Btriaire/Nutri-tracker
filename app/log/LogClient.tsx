"use client";

import GlucoseDayCard from "@/app/components/GlucoseDayCard";
import { useGlucoseDay } from "@/app/lib/use-glucose-day";
import { mealGlucoseResponses, mealAnchors, DEFAULT_GLUCOSE_TARGET, type MealAnchor } from "@/app/lib/glucose";
import MealTimeSheet from "@/app/components/MealTimeSheet";
import OfflineMealCapture from "@/app/components/OfflineMealCapture";
import { SYNCED_EVENT } from "@/app/lib/offline-meals";
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { format } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";
import MealSection from "@/app/components/MealSection";
import DateNav from "@/app/components/DateNav";
import VoiceMealModal from "@/app/components/VoiceMealModal";
import DayTemplateModal from "@/app/components/DayTemplateModal";
import LogCalendar from "@/app/components/LogCalendar";
import PeriodModal from "@/app/components/PeriodModal";
import EstimatedDayBanner from "@/app/components/EstimatedDayBanner";
import WaterTracker from "@/app/components/WaterTracker";
import FastingTimer from "@/app/components/FastingTimer";
import AlcoolTracker from "@/app/components/AlcoolTracker";
import SupplementLogger from "@/app/components/SupplementLogger";
import MicronutrientTracker from "@/app/components/MicronutrientTracker";
import MacroContributionPanel from "@/app/components/MacroContributionPanel";
import MealMicronutrientsPanel from "@/app/components/MealMicronutrientsPanel";
import { extractMicronutrientsForced, logMicronutrients } from "@/app/lib/micronutrient-extractor";
import type { DayLog, FoodEntry, MealType, DayTotals, NutritionGoals, Lang, HungerLevel, TrackedNutrients, DayType, AlcoolDrink, MicronutrientDay, SupplementLog, DietProgramPrefs } from "@/app/lib/types";
import { checkDietCompliance, normalizeFoodName, resolveDietProgramId, DIET_PROGRAMS } from "@/app/lib/diet-program";
import LifeNoteModal from "@/app/components/LifeNoteModal";
import type { LifeNote } from "@/app/api/life-notes/route";
import { addDays } from "date-fns";
import { flushLifeQueue } from "@/app/lib/life-keywords";
import ResumeBanner from "@/app/components/ResumeBanner";
import EggDietBanner from "@/app/components/EggDietBanner";
import type { EggProgramPrefs } from "@/app/lib/egg-diet";
import DietProgramInfoModal from "@/app/components/DietProgramInfoModal";
import AlternativeFoodsModal from "@/app/components/AlternativeFoodsModal";
import HungerTimeline from "@/app/components/HungerTimeline";

type MealPhotos = Partial<Record<MealType, string>>;
import type { AddedInfo } from "@/app/components/FoodSearchModal";
import { pct } from "@/app/lib/nutrition";
import { IconCheck, IconLock, IconLockOpen, IconX, IconMicrophone, IconCamera, IconSalt, IconCandy, IconAvocado, IconInfoCircle, IconPlayerPause, IconPlayerPlay, IconArrowsExchange, IconCalendarPlus, IconCalendarMonth, IconStethoscope, IconTarget, IconLoader2, IconDroplet, IconChevronDown, IconChevronUp, IconHeartHandshake } from "@tabler/icons-react";
import AIInsightBox from "@/app/components/AIInsightBox";
import DayPhotos from "@/app/components/DayPhotos";
import DayTypeSelector from "@/app/components/DayTypeSelector";
import MeasurementReminderBanner from "@/app/components/MeasurementReminderBanner";
import FaceScanReminderBanner from "@/app/components/FaceScanReminderBanner";
import type { DayPhoto } from "@/app/api/photos/route";
import { levelBarStyle, levelBarBg, levelBarClip, levelColor } from "@/app/lib/colors";
import QualityScoreBadge from "@/app/components/QualityScoreBadge";
import QualityScoreDetail from "@/app/components/QualityScoreDetail";
import { computeQualityScore } from "@/app/lib/meal-quality";

const MEALS: MealType[] = ["breakfast", "morning_snack", "lunch", "snacks", "dinner"];
/** Entier avec separateur de milliers francais : 2810 -> "2 810". */
const int = (n: number) => Math.round(n).toLocaleString("fr-FR");

// ─── SVG helpers for the daily summary ───────────────────────────────────────

/** Donut arc showing calories eaten vs goal */
function CalorieArc({ eaten, goal, size = 80 }: { eaten: number; goal: number; size?: number }) {
  const cx   = size / 2;
  const R    = cx - 6;
  const circ = 2 * Math.PI * R;
  const fraction = Math.min(1.05, eaten / Math.max(1, goal));
  const over     = fraction > 1;
  const col      = over ? "var(--danger)" : fraction > 0.88 ? "var(--calories)" : fraction > 0.65 ? "var(--carbs)" : "var(--ok)";
  const dashArr  = `${Math.min(fraction, 1) * circ} ${circ}`;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: "block", flexShrink: 0 }}>
      {/* Track */}
      <circle cx={cx} cy={cx} r={R} fill="none" stroke="var(--layer-2)" strokeWidth={7} />
      {/* Filled arc */}
      <motion.circle
        cx={cx} cy={cx} r={R}
        fill="none" stroke={col} strokeWidth={7} strokeLinecap="round"
        strokeDasharray={dashArr}
        transform={`rotate(-90 ${cx} ${cx})`}
        initial={{ strokeDasharray: `0 ${circ}` }}
        animate={{ strokeDasharray: dashArr }}
        transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
      />
      {/* Glow dot at tip */}
      {fraction > 0.02 && fraction < 1 && (() => {
        const angle = (fraction * 360 - 90) * (Math.PI / 180);
        const tx = cx + R * Math.cos(angle);
        const ty = cx + R * Math.sin(angle);
        return <circle cx={tx} cy={ty} r={4} fill={col} opacity={0.7} />;
      })()}
      {/* Center text */}
      <text x={cx} y={cx + 1} textAnchor="middle" dominantBaseline="auto"
        fontSize={eaten >= 10000 ? 13 : 16} fontWeight="700"
        fill="var(--calories)" style={{ fontVariantNumeric: "tabular-nums" }}>
        {int(eaten)}
      </text>
      <text x={cx} y={cx + 15} textAnchor="middle" dominantBaseline="auto"
        fontSize={11} fill="var(--text-muted)">
        kcal
      </text>
    </svg>
  );
}

/** Horizontal SVG calorie budget bar */
function CalorieBudgetBar({ eaten, goal, remaining }: { eaten: number; goal: number; remaining: number }) {
  const fraction = Math.min(1.1, eaten / Math.max(1, goal));
  const over     = remaining < 0;
  const col      = over ? "var(--danger)" : fraction > 0.88 ? "var(--calories)" : fraction > 0.65 ? "var(--carbs)" : "var(--ok)";
  const W        = 200; // viewBox width
  const H        = 8;
  const fillW    = Math.min(1, fraction) * W;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} style={{ display: "block" }}>
      {/* Track */}
      <rect x={0} y={0} width={W} height={H} rx={H / 2} fill="var(--layer-2)" />
      {/* Fill */}
      <motion.rect
        x={0} y={0} height={H} rx={H / 2}
        fill={col}
        initial={{ width: 0 }}
        animate={{ width: fillW }}
        transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
      />
      {/* Goal tick */}
      <rect x={W - 1.5} y={0} width={1.5} height={H} rx={0.75} fill="rgba(255,255,255,0.25)" />
      {/* Glow cap */}
      {fraction > 0.04 && !over && (
        <motion.circle
          cy={H / 2} r={H / 2 + 1}
          fill={col} opacity={0.45}
          initial={{ cx: 0 }}
          animate={{ cx: fillW }}
          transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
        />
      )}
    </svg>
  );
}

/** Three SVG macro bars — P / G / L */
function MacroSVGBars({
  protein, carbs, fat,
}: {
  protein: { val: number; goal: number };
  carbs:   { val: number; goal: number };
  fat:     { val: number; goal: number };
}) {
  const rows = [
    { label: "Protéines", color: "var(--info)", ...protein },
    { label: "Glucides",  color: "var(--carbs)", ...carbs },
    { label: "Lipides",   color: "var(--protein)", ...fat },
  ];
  const W = 200; // viewBox plot width per bar
  const BH = 5;  // bar height
  const RH = 22; // row height

  return (
    <div className="grid grid-cols-3 gap-x-3 gap-y-0">
      {rows.map(({ label, color, val, goal }) => {
        const fraction = goal > 0 ? Math.min(1, val / goal) : 0;
        const fillW    = fraction * W;
        const col      = fraction > 1 ? "var(--danger)" : color;
        return (
          <div key={label}>
            <p className="text-[12px]" style={{ color: "var(--text-secondary)" }}>{label}</p>
            <p className="mb-1 whitespace-nowrap tabular-nums">
              <span className="text-[15px] font-semibold" style={{ color: col }}>{Math.round(val)}</span>
              <span className="text-[12px]" style={{ color: "var(--text-muted)" }}> / {goal} g</span>
            </p>
            <svg viewBox={`0 0 ${W} ${BH}`} width="100%" height={BH} style={{ display: "block" }}>
              <rect x={0} y={0} width={W} height={BH} rx={BH / 2} fill="var(--layer-2)" />
              <motion.rect
                x={0} y={0} height={BH} rx={BH / 2}
                fill={col}
                initial={{ width: 0 }}
                animate={{ width: fillW }}
                transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
          </div>
        );
      })}
    </div>
  );
}

function TrackedNutrientPill({
  Icon, label, unit, value, goal, color, invertAlert = false,
}: {
  Icon: React.ComponentType<{ size?: number; stroke?: number; style?: React.CSSProperties }>;
  label: string; unit: string;
  value: number; goal: number; color: string; invertAlert?: boolean;
}) {
  const fraction = goal > 0 ? value / goal : 0;
  const over = fraction > 1;
  return (
    <div className="flex items-center gap-2">
      <Icon size={14} stroke={1.6} style={{ color, flexShrink: 0 }} />
      <span className="text-[12px] w-[92px] flex-shrink-0" style={{ color: "var(--text-secondary)" }}>{label}</span>
      <div className="flex-1 h-[5px] rounded-full overflow-hidden" style={{ background: "var(--layer-2)" }}>
        <div className="h-full rounded-full w-full"
          style={levelBarStyle(over && invertAlert ? 1.1 : fraction)} />
      </div>
      <span className="flex-shrink-0 text-right whitespace-nowrap tabular-nums" style={{ minWidth: 104 }}>
        <span className="text-[13px] font-semibold" style={{ color: over && invertAlert ? "var(--danger)" : levelColor(fraction) }}>{int(value)}</span>
        <span className="text-[12px]" style={{ color: "var(--text-muted)" }}> / {int(goal)} {unit}</span>
      </span>
    </div>
  );
}

interface Props {
  date:             string;
  initialLog:       DayLog | null;
  goals:            NutritionGoals;
  lang?:            Lang;
  trackedNutrients?: TrackedNutrients;
  dietProgram?:     DietProgramPrefs;
  morningSnack?:    boolean;
  eggProgram?:      EggProgramPrefs | null;
}

export default function LogClient({ date, initialLog, goals, lang = "fr", trackedNutrients, dietProgram, morningSnack = false, eggProgram = null }: Props) {
  const router = useRouter();
  const [showVoice,    setShowVoice]    = useState(false);
  const [showTemplate, setShowTemplate] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  const [period, setPeriod] = useState<{ from: string; to: string } | null>(null);
  const [calendarKey, setCalendarKey] = useState(0);
  // Changements de vie ou de comportement (dictee) : notes du jour + reprise des etats persistants
  const [showLife,      setShowLife]      = useState(false);
  const [lifeNotes,     setLifeNotes]     = useState<LifeNote[]>([]);
  // Reprise automatique de la veille (une fois par jour), puis +/- par note
  useEffect(() => {
    let cancelled = false;
    const todayStr = format(new Date(), "yyyy-MM-dd");
    fetch(`/api/life-notes?date=${date}`)
      .then((r) => (r.ok ? r.json() : { notes: [] }))
      .then(async (d: { notes?: LifeNote[]; carried?: boolean }) => {
        if (cancelled) return;
        setLifeNotes(d.notes ?? []);
        if (d.carried === false && date === todayStr) {
          const res = await fetch(`/api/life-notes?date=${date}`, { method: "PUT" });
          if (res.ok && !cancelled) setLifeNotes(((await res.json()) as { notes?: LifeNote[] }).notes ?? []);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [date]);
  // Notes dictees hors ligne ou en echec : renvoyees a l'ouverture du journal
  useEffect(() => {
    flushLifeQueue().then((sent) => {
      if (sent === 0) return;
      fetch(`/api/life-notes?date=${date}`)
        .then((r) => (r.ok ? r.json() : { notes: [] }))
        .then((d: { notes?: LifeNote[] }) => setLifeNotes(d.notes ?? []))
        .catch(() => {});
    }).catch(() => {});
  }, [date]);
  const removeLifeNote = async (id: string) => {
    setLifeNotes((prev) => prev.filter((n) => n.id !== id));
    if (id.startsWith("local-")) return;
    await fetch(`/api/life-notes?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
  };
  // - / + sur UN item : l'intensite monte ou baisse ; en dessous de 1, l'item est retire (la note aussi s'il ne reste rien)
  const stepLifeItem = async (note: LifeNote, keyword: string, delta: number) => {
    const level = (note.levels?.[keyword] ?? 1) + delta;
    if (level < 1) {
      const keywords = note.keywords.filter((k) => k !== keyword);
      if (keywords.length === 0) { await removeLifeNote(note.id); return; }
      const levels = { ...(note.levels ?? {}) }; delete levels[keyword];
      setLifeNotes((prev) => prev.map((n) => (n.id === note.id ? { ...n, keywords, levels } : n)));
      if (!note.id.startsWith("local-")) await fetch(`/api/life-notes?id=${encodeURIComponent(note.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keywords, levels }) }).catch(() => {});
      return;
    }
    const levels = { ...(note.levels ?? {}), [keyword]: Math.min(3, level) };
    setLifeNotes((prev) => prev.map((n) => (n.id === note.id ? { ...n, levels } : n)));
    if (!note.id.startsWith("local-")) await fetch(`/api/life-notes?id=${encodeURIComponent(note.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keywords: note.keywords, levels }) }).catch(() => {});
  };
  const [showAlternatives, setShowAlternatives] = useState(false);
  const [entries,      setEntries]      = useState<FoodEntry[]>(initialLog?.entries ?? []);
  const [waterMl,      setWaterMl]      = useState(initialLog?.waterMl ?? 0);
  const [alcoolDrinks, setAlcoolDrinks] = useState<AlcoolDrink[]>(
    (initialLog as (DayLog & { alcoolDrinks?: AlcoolDrink[] }) | null)?.alcoolDrinks ?? []
  );
  const [mealHunger, setMealHunger] = useState<Partial<Record<MealType, HungerLevel>>>(
    (initialLog as (DayLog & { mealHunger?: Partial<Record<MealType, HungerLevel>> }) | null)?.mealHunger ?? {}
  );
  const initialDayType = (initialLog as (DayLog & { dayType?: DayType }) | null)?.dayType;
  const initialJetlag  = (initialLog as (DayLog & { jetlag?: boolean })  | null)?.jetlag;
  const [toast,     setToast]      = useState<AddedInfo | null>(null);
  const [validated,      setValidated]      = useState((initialLog as { validated?: boolean } | null)?.validated ?? false);
  const [validating,     setValidating]     = useState(false);
  const [showValidateModal, setShowValidateModal] = useState(false);
  const [mealPhotos, setMealPhotos] = useState<MealPhotos>({});
  const [dayPhotos,  setDayPhotos]  = useState<DayPhoto[]>([]);
  const [micronutrientData, setMicronutrientData] = useState<MicronutrientDay | null>(null);
  const [supplementLog, setSupplementLog] = useState<SupplementLog | null>(null);
  const [showDietInfo, setShowDietInfo] = useState(false);
  const [dietExceptions, setDietExceptions] = useState<string[]>(dietProgram?.exceptions ?? []);
  const [dietPaused, setDietPaused] = useState(initialLog?.dietPaused ?? false);
  // Heure reelle de chaque repas (epoch ms), quand elle differe de l'heure de saisie des aliments.
  const [mealTimes, setMealTimes] = useState<Partial<Record<MealType, number>>>(initialLog?.mealTimes ?? {});
  const [mealTimeSheet, setMealTimeSheet] = useState<MealType | null>(null);
  const [qualityDetailOpen, setQualityDetailOpen] = useState(false);
  const [trackersOpen, setTrackersOpen] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Unlock mechanic: explicit "Modifier" button, 2nd tap confirms ────────
  const [unlockConfirming, setUnlockConfirming] = useState(false);
  const unlockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleUnlockTap = useCallback(async () => {
    if (!unlockConfirming) {
      setUnlockConfirming(true);
      if (unlockTimer.current) clearTimeout(unlockTimer.current);
      unlockTimer.current = setTimeout(() => setUnlockConfirming(false), 3000);
      return;
    }
    if (unlockTimer.current) clearTimeout(unlockTimer.current);
    setUnlockConfirming(false);
    setValidated(false);
    await fetch("/api/log", {
      method:  "PATCH",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ date, validated: false }),
    });
  }, [unlockConfirming, date]);

  const fetchMicronutrients = useCallback(() => {
    fetch(`/api/micronutrient-intakes?date=${date}`, { cache: "no-store" })
      .then((r) => r.ok ? r.json() : {})
      .then((data: { log?: MicronutrientDay }) => setMicronutrientData(data.log ?? null))
      .catch(() => setMicronutrientData(null));
    fetch(`/api/supplement-intakes?date=${date}`, { cache: "no-store" })
      .then((r) => r.ok ? r.json() : {})
      .then((data: { log?: SupplementLog }) => setSupplementLog(data.log ?? null))
      .catch(() => setSupplementLog(null));
  }, [date]);

  useEffect(() => {
    setEntries(initialLog?.entries ?? []);
    setWaterMl(initialLog?.waterMl ?? 0);
    setAlcoolDrinks((initialLog as (DayLog & { alcoolDrinks?: AlcoolDrink[] }) | null)?.alcoolDrinks ?? []);
    setValidated((initialLog as { validated?: boolean } | null)?.validated ?? false);
    setMealHunger((initialLog as (DayLog & { mealHunger?: Partial<Record<MealType, HungerLevel>> }) | null)?.mealHunger ?? {});
    setDietPaused(initialLog?.dietPaused ?? false);
    setMealTimes(initialLog?.mealTimes ?? {});
    // Load meal photos for this date
    fetch(`/api/log/photos?date=${date}`)
      .then((r) => r.ok ? r.json() : {})
      .then((data: { photos?: MealPhotos }) => setMealPhotos(data.photos ?? {}))
      .catch(() => setMealPhotos({}));
    // Load day photos
    fetch(`/api/photos?date=${date}`)
      .then((r) => r.ok ? r.json() : { photos: [] })
      .then((data: { photos?: DayPhoto[] }) => setDayPhotos(data.photos ?? []))
      .catch(() => setDayPhotos([]));
    // Load micronutrient data
    fetchMicronutrients();
  }, [date, initialLog, fetchMicronutrients]);

  const handleValidate = async () => {
    setValidating(true);
    try {
      await fetch("/api/log", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, validated: true }),
      });
      setValidated(true);
      setShowValidateModal(false);
    } finally { setValidating(false); }
  };

  // Heure de chaque repas : corrigee (mealTimes) ou premiere saisie. Sauvegardee sur le journal du jour.
  const mealAnchorByMeal = useMemo(() => Object.fromEntries(mealAnchors(entries, mealTimes).map((a) => [a.meal, a])) as Partial<Record<MealType, MealAnchor>>, [entries, mealTimes]);
  const loggedAnchorByMeal = useMemo(() => Object.fromEntries(mealAnchors(entries).map((a) => [a.meal, a])) as Partial<Record<MealType, MealAnchor>>, [entries]);
  const saveMealTime = async (meal: MealType, timeMs: number | null) => {
    const previous = mealTimes;
    setMealTimes((m) => { const n = { ...m }; if (timeMs === null) delete n[meal]; else n[meal] = timeMs; return n; });
    try {
      const res = await fetch("/api/log", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date, mealTime: { meal, timeMs } }) });
      if (!res.ok) throw new Error();
    } catch {
      setMealTimes(previous);
      alert("Impossible d'enregistrer l'heure du repas. Réessaie.");
    }
  };

  // Glycemie : une requete par jour, la reponse de chaque repas se recalcule a chaque aliment ajoute.
  const glucose = useGlucoseDay(date, !!goals.glucoseTracking);
  const glucoseReadings = glucose.readings;
  const glucoseResponses = useMemo(
    () => (glucoseReadings ? mealGlucoseResponses(entries, glucoseReadings, mealTimes) : {}),
    [entries, glucoseReadings, mealTimes],
  );
  const glucoseTarget = {
    min: goals.glucoseTargetMinMmol ?? DEFAULT_GLUCOSE_TARGET.min,
    max: goals.glucoseTargetMaxMmol ?? DEFAULT_GLUCOSE_TARGET.max,
  };

  const totals: DayTotals = entries.reduce(
    (acc, e) => ({
      calories:      acc.calories      + e.nutrition.calories,
      proteinG:      acc.proteinG      + e.nutrition.proteinG,
      carbsG:        acc.carbsG        + e.nutrition.carbsG,
      fatG:          acc.fatG          + e.nutrition.fatG,
      fiberG:        acc.fiberG        + e.nutrition.fiberG,
      sugarG:        (acc.sugarG       ?? 0) + (e.nutrition.sugarG       ?? 0),
      sodiumMg:      (acc.sodiumMg     ?? 0) + (e.nutrition.sodiumMg     ?? 0),
      saturatedFatG: (acc.saturatedFatG ?? 0) + (e.nutrition.saturatedFatG ?? 0),
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, sugarG: 0, sodiumMg: 0, saturatedFatG: 0 },
  );

  const remaining = goals.dailyCalories - Math.round(totals.calories);
  const dayQuality = computeQualityScore(totals, goals, 1, entries.map(e => e.name));

  const activeDietProgramId = resolveDietProgramId(dietProgram);

  const dietReport = useMemo(
    () => (activeDietProgramId && !dietPaused ? checkDietCompliance(entries, dietExceptions, activeDietProgramId) : null),
    [entries, activeDietProgramId, dietPaused, dietExceptions]
  );

  const handleDismissViolation = (foodName: string) => {
    const key = normalizeFoodName(foodName);
    setDietExceptions((prev) => {
      if (prev.includes(key)) return prev;
      const next = [...prev, key];
      fetch("/api/goals", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dietProgram: { programId: activeDietProgramId, enabled: activeDietProgramId === "tl", exceptions: next } }),
      }).catch((err) => console.error("Failed to save diet exception:", err));
      return next;
    });
  };

  const handleToggleDietPause = () => {
    const next = !dietPaused;
    setDietPaused(next);
    fetch("/api/log", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, dietPaused: next }),
    }).catch((err) => console.error("Failed to save diet pause:", err));
  };

  const journalInsightData = useMemo(() => ({
    date,
    entries: entries.map((e) => ({
      name:     e.name,
      grams:    e.servingGrams,
      calories: Math.round(e.nutrition.calories),
    })),
    totals: {
      calories:      Math.round(totals.calories),
      proteinG:      Math.round(totals.proteinG),
      carbsG:        Math.round(totals.carbsG),
      fatG:          Math.round(totals.fatG),
      fiberG:        Math.round(totals.fiberG),
      sugarG:        Math.round(totals.sugarG ?? 0),
      sodiumMg:      Math.round(totals.sodiumMg ?? 0),
      saturatedFatG: Math.round(totals.saturatedFatG ?? 0),
    },
    goals: {
      dailyCalories:     goals.dailyCalories,
      proteinGrams:      goals.proteinGrams,
      carbsGrams:        goals.carbsGrams,
      fatGrams:          goals.fatGrams,
      fiberGrams:        goals.fiberGrams,
      sugarGrams:        goals.sugarGrams,
      sodiumMg:          goals.sodiumMg,
      saturatedFatGrams: goals.saturatedFatGrams,
    },
    trackedNutrients,
    waterMl,
    waterGoal: goals.waterMl ?? 2000,
    mealHunger,
    supplements: (supplementLog?.intakes ?? []).map((i) => ({
      name:  i.supplementName,
      time:  i.time,
      moment: i.moment,
    })),
    micronutrients: Object.entries(
      (micronutrientData?.intakes ?? []).reduce((acc, i) => {
        acc[i.code] = (acc[i.code] ?? 0) + i.amount;
        return acc;
      }, {} as Record<string, number>)
    ).map(([code, amount]) => ({
      code,
      amount: Math.round(amount * 10) / 10,
      unit: micronutrientData?.intakes?.find((i) => i.code === code)?.unit ?? "",
    })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [date, entries.length, Math.round(totals.calories), waterMl, mealHunger, supplementLog, micronutrientData]);

  // Extracts + logs micronutrients for freshly-added entries — shared by every path that
  // can introduce new food entries, so none of them can silently skip this step.
  const syncNewEntryMicronutrients = (newEntries: FoodEntry[]) => {
    if (!newEntries.length) return;
    Promise.all(
      newEntries.map(async (entry) => {
        const time = format(new Date(Number(entry.loggedAt?.seconds ?? 0) * 1000 || Date.now()), "HH:mm");
        const intakes = await extractMicronutrientsForced(entry.nutrition, entry.name, entry.servingGrams, entry.name, time);
        return logMicronutrients(date, intakes);
      })
    ).then(fetchMicronutrients);
  };

  const handleMealChange = (meal: MealType, mealEntries: FoodEntry[]) => {
    const prevIds = new Set(entries.filter((e) => e.meal === meal).map((e) => e.id));
    const newEntries = mealEntries.filter((e) => !prevIds.has(e.id));

    setEntries((prev) => [...prev.filter((e) => e.meal !== meal), ...mealEntries]);
    syncNewEntryMicronutrients(newEntries);
  };

  // Voice logging can distribute items across several meals in one go, so (unlike
  // handleMealChange) it needs to diff against the *whole* day's entries, not just one
  // meal's. Previously this only called router.refresh() — the calorie/macro totals
  // updated, but the micronutrient-extraction step was silently skipped entirely.
  // Repas notes hors ligne puis envoyes : on recharge la journee (aliments + heures de repas).
  useEffect(() => {
    const reload = async () => {
      try {
        const res = await fetch(`/api/log?date=${date}`);
        if (!res.ok) return;
        const { dayLog } = await res.json() as { dayLog: { entries?: FoodEntry[]; mealTimes?: Partial<Record<MealType, number>> } | null };
        setEntries(dayLog?.entries ?? []);
        setMealTimes(dayLog?.mealTimes ?? {});
      } catch { /* reseau encore instable : le prochain envoi rechargera */ }
    };
    window.addEventListener(SYNCED_EVENT, reload);
    return () => window.removeEventListener(SYNCED_EVENT, reload);
  }, [date]);

  const handleVoiceAdded = async () => {
    setShowVoice(false);
    try {
      const res = await fetch(`/api/log?date=${date}`);
      if (res.ok) {
        const { dayLog } = await res.json() as { dayLog: { entries?: FoodEntry[] } | null };
        const freshEntries = dayLog?.entries ?? [];
        const prevIds = new Set(entries.map((e) => e.id));
        const newEntries = freshEntries.filter((e) => !prevIds.has(e.id));
        setEntries(freshEntries);
        syncNewEntryMicronutrients(newEntries);
      }
    } catch (err) {
      console.error("Voice meal refetch failed:", err);
    }
    router.refresh();
  };

  const handleHungerChange = async (meal: MealType, level: HungerLevel | null) => {
    const next = { ...mealHunger };
    if (level == null) delete next[meal]; else next[meal] = level;
    setMealHunger(next);
    await fetch("/api/log", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, mealHunger: next }),
    });
  };

  const handlePhotoChange = (meal: MealType, url: string | null) => {
    setMealPhotos((prev) => {
      const next = { ...prev };
      if (url) next[meal] = url; else delete next[meal];
      return next;
    });
  };

  const showToast = (info: AddedInfo) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(info);
    toastTimer.current = setTimeout(() => setToast(null), 2500);
  };

  return (
    <div className="relative min-h-screen" style={{ paddingBottom: "80px" }}>
      <div className="bg-orbs" />

      <div className="relative z-10 max-w-md mx-auto px-4 py-6 md:ml-[220px]">
        {/* Date nav */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mb-5 flex flex-col gap-3"
        >
          <DateNav date={date} />
          {/* Outils du jour : une rangee a part pour laisser toute la place aux fleches de date */}
          <div className="flex items-center justify-between gap-2" role="toolbar" aria-label="Outils du journal">
          {/* Face & eye scan — Nutri-IA wellness photo analysis */}
          <Link
            href="/health/face-scan"
            aria-label="Scan visage"
            className="flex-shrink-0 w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-90"
            style={{ background: "var(--surface)", border: "1px solid var(--border-strong)", color: "var(--text-secondary)" }}
          >
            <IconCamera size={17} stroke={1.8} />
          </Link>
          {/* Voice meal logging — Nutri-IA */}
          <button
            onClick={() => setShowVoice(true)}
            aria-label="Dicter mon repas"
            className="flex-shrink-0 w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-90"
            style={{ background: "var(--surface)", border: "1px solid var(--border-strong)", color: "var(--text-secondary)" }}
          >
            <IconMicrophone size={17} stroke={1.8} />
          </button>
          {/* Changement de vie ou de comportement — dictee */}
          <button
            onClick={() => setShowLife(true)}
            aria-label="Changement de vie ou de comportement"
            className="flex-shrink-0 w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-90"
            style={{ background: "var(--surface)", border: "1px solid var(--border-strong)", color: "var(--text-secondary)" }}
          >
            <IconHeartHandshake size={17} stroke={1.8} />
          </button>
          {/* Calendrier : jours vides, partiels, estimes ; remplir une periode */}
          <button
            onClick={() => setShowCalendar(true)}
            aria-label="Calendrier du journal et périodes à remplir"
            className="flex-shrink-0 w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-90"
            style={{ background: "var(--surface)", border: "1px solid var(--border-strong)", color: "var(--text-secondary)" }}
          >
            <IconCalendarMonth size={17} stroke={1.8} />
          </button>
          {/* Journee type : rattraper un jour non saisi */}
          <button
            onClick={() => setShowTemplate(true)}
            aria-label="Journée type : rattraper un jour non saisi"
            className="flex-shrink-0 w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-90"
            style={{ background: "var(--surface)", border: "1px solid var(--border-strong)", color: "var(--text-secondary)" }}
          >
            <IconCalendarPlus size={17} stroke={1.8} />
          </button>
          {/* Aliments Alternatifs — calorie-matched food substitution tool */}
          <button
            onClick={() => setShowAlternatives(true)}
            aria-label="Aliments Alternatifs"
            className="flex-shrink-0 w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-90"
            style={{ background: "var(--surface)", border: "1px solid var(--border-strong)", color: "var(--text-secondary)" }}
          >
            <IconArrowsExchange size={17} stroke={1.8} />
          </button>
          </div>
        </motion.div>

        <EstimatedDayBanner date={date} onChanged={async () => {
              try {
                const res = await fetch(`/api/log?date=${date}`);
                if (res.ok) setEntries(((await res.json()) as { dayLog: { entries?: FoodEntry[] } | null }).dayLog?.entries ?? []);
              } catch { /* la page se recharge ci-dessous */ }
              router.refresh();
            }} />
        <EggDietBanner date={date} eggProgram={eggProgram} morningSnack={morningSnack} />
        {/* Changements de vie ou de comportement du jour (compact) : - / + sur chaque item, repris de la veille */}
        {lifeNotes.length > 0 && (
          <div className="glass px-3 py-2 mb-4 flex flex-wrap items-center gap-1.5">
            <IconHeartHandshake size={14} stroke={1.8} style={{ color: "var(--text-muted)" }} aria-hidden />
            {lifeNotes.flatMap((n) => {
              const hasKeywords = (n.keywords ?? []).length > 0;
              const items = hasKeywords ? n.keywords : [n.summary || n.text];
              return items.map((k) => {
                const level = n.levels?.[k] ?? 1;
                return (
                  <span key={`${n.id}-${k}`} className="inline-flex items-center rounded-full pl-0.5 pr-0.5"
                    style={{ background: "var(--layer-2)", border: "1px solid var(--border)" }}>
                    <button onClick={() => (hasKeywords ? stepLifeItem(n, k, -1) : removeLifeNote(n.id))} aria-label={`Moins : ${k}`}
                      className="w-8 h-8 rounded-full flex items-center justify-center text-[16px] leading-none"
                      style={{ color: "var(--danger)" }}>−</button>
                    <span className="text-[12px] max-w-[9.5rem] truncate" style={{ color: "var(--text-primary)" }}>{k}</span>
                    {hasKeywords && (
                      <span className="text-[8px] ml-1 tracking-tighter" style={{ color: "var(--text-muted)" }} aria-label={`Intensité ${level} sur 3`}>
                        {"●".repeat(level)}
                      </span>
                    )}
                    {hasKeywords && (
                      <button onClick={() => stepLifeItem(n, k, 1)} aria-label={`Plus : ${k}`}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-[16px] leading-none"
                        style={{ color: "var(--ok)" }}>+</button>
                    )}
                  </span>
                );
              });
            })}
          </div>
        )}

        {/* Hors ligne : saisie minimale d'un repas, envoyee au retour du reseau */}
        <OfflineMealCapture />

        <ResumeBanner />
        <MeasurementReminderBanner />
        <FaceScanReminderBanner />

        {/* ── Fasting Timer ── */}
        {goals.intermittentFasting?.enabled && (
          <FastingTimer date={date} fastingConfig={goals.intermittentFasting} />
        )}

        {/* Day photos + type */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.04 }}
          className="mb-4"
        >
          <DayPhotos date={date} initialPhotos={dayPhotos} />
          {/* Day type selector — compact row below photos */}
          <div className="mt-3 px-0.5">
            <p className="text-[12px] mb-1.5" style={{ color: "var(--text-muted)" }}>
              Type de journée
            </p>
            <DayTypeSelector
              date={date}
              initialType={initialDayType}
              initialJetlag={initialJetlag}
            />
          </div>
        </motion.div>

        {/* Daily summary */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          className="mb-5 rounded-2xl p-5"
          style={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
            boxShadow: "0 10px 30px -14px rgba(249,115,22,0.4)",
          }}
        >
          {/* ── Calorie arc + stats row ── */}
          <div className="flex items-center gap-4 mb-4">
            <CalorieArc eaten={Math.round(totals.calories)} goal={goals.dailyCalories} size={80} />
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-semibold tabular-nums mb-1.5"
                style={{ color: remaining >= 0 ? "var(--text-primary)" : "var(--danger)" }}>
                {remaining >= 0 ? `Reste ${int(remaining)} kcal` : `${int(-remaining)} kcal en trop`}
              </p>
              <CalorieBudgetBar
                eaten={Math.round(totals.calories)}
                goal={goals.dailyCalories}
                remaining={remaining}
              />
              <p className="text-[12px] mt-1.5 tabular-nums" style={{ color: "var(--text-muted)" }}>
                {int(totals.calories)} / {int(goals.dailyCalories)} kcal
              </p>
            </div>
            {dayQuality && (
              <button
                onClick={() => setQualityDetailOpen(v => !v)}
                className="flex flex-col items-center gap-1 flex-shrink-0 transition-all active:scale-95"
                aria-label="Détail de la qualité nutritionnelle du jour"
              >
                <QualityScoreBadge score={dayQuality.score} size={52} />
                <span className="text-[12px] font-medium" style={{ color: "var(--text-muted)" }}>Qualité</span>
              </button>
            )}
          </div>

          {/* ── SVG Macro bars ── */}
          <MacroSVGBars
            protein={{ val: totals.proteinG, goal: goals.proteinGrams }}
            carbs={{   val: totals.carbsG,   goal: goals.carbsGrams }}
            fat={{     val: totals.fatG,     goal: goals.fatGrams }}
          />

          {/* ── Détail qualité nutritionnelle (dépliable) ── */}
          {dayQuality && (
            <AnimatePresence initial={false}>
              {qualityDetailOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }}
                  style={{ overflow: "hidden" }}
                >
                  <div className="mt-3 pt-3 rounded-xl p-3"
                    style={{ borderTop: "1px solid var(--layer-3)", background: `color-mix(in srgb, ${dayQuality.color} 5%, transparent)`, border: `1px solid color-mix(in srgb, ${dayQuality.color} 20%, transparent)` }}>
                    <p className="text-[12px] font-semibold mb-2" style={{ color: dayQuality.color }}>
                      Qualité nutritionnelle du jour · {dayQuality.label}
                    </p>
                    <QualityScoreDetail quality={dayQuality} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          )}

          {/* Validate / Unlock button */}
          {validated ? (
            <div className="mt-4 flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl"
              style={{ background: "rgba(34,197,94,0.08)", border: "1px solid rgba(34,197,94,0.3)" }}>
              <div className="flex items-center gap-2">
                <IconLock size={13} style={{ color: "var(--ok)" }} />
                <span className="text-[12px] font-medium" style={{ color: "var(--ok)" }}>Journée validée</span>
              </div>
              {/* Unlock button — explicit label, 2nd tap confirms (auto-cancels after 3s) */}
              <button
                onClick={handleUnlockTap}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg transition-all active:scale-90"
                style={{
                  background: unlockConfirming ? "rgba(239,68,68,0.18)" : "var(--layer-2)",
                  border: `1px solid ${unlockConfirming ? "rgba(239,68,68,0.5)" : "var(--layer-3)"}`,
                  color: unlockConfirming ? "var(--danger)" : "var(--text-muted)",
                }}
                title="Déverrouiller pour modifier la journée"
              >
                <IconLockOpen size={11} />
                <span className="text-[12px] font-medium">{unlockConfirming ? "Confirmer ?" : "Modifier"}</span>
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowValidateModal(true)}
              className="w-full mt-4 flex items-center justify-center gap-2 py-2.5 rounded-xl text-[13px] font-medium transition-all"
              style={{
                background: "var(--layer-1)",
                border: "1px solid var(--border)",
                color: "var(--text-secondary)",
              }}
            >
              <IconCheck size={14} stroke={1.5} />
              Valider la journée
            </button>
          )}
        </motion.div>

        {/* Tracked nutrients — compact strip. Protein is deliberately excluded here:
            it's already shown as its own bar in the daily summary card just above,
            so repeating it as a pill would be the same number twice on screen. */}
        {trackedNutrients && (trackedNutrients.sodium || trackedNutrients.sugar || trackedNutrients.saturatedFat) && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.065 }}
            className="glass px-4 py-3 mb-5"
          >
            <div className="space-y-2.5">
              {trackedNutrients.sodium && (
                <TrackedNutrientPill Icon={IconSalt} label="Sodium" unit="mg"
                  value={Math.round(totals.sodiumMg ?? 0)} goal={goals.sodiumMg ?? 2000} color="#f59e0b" invertAlert />
              )}
              {trackedNutrients.sugar && (
                <TrackedNutrientPill Icon={IconCandy} label="Sucres" unit="g"
                  value={Math.round(totals.sugarG ?? 0)} goal={goals.sugarGrams ?? 50} color="#ec4899" invertAlert />
              )}
              {trackedNutrients.saturatedFat && (
                <TrackedNutrientPill Icon={IconAvocado} label="Graisses sat." unit="g"
                  value={Math.round(totals.saturatedFatG ?? 0)} goal={goals.saturatedFatGrams ?? 20} color="var(--fat)" invertAlert />
              )}
            </div>

            <div className="mt-3">
              <MacroContributionPanel entries={entries} trackedNutrients={trackedNutrients} />
            </div>
          </motion.div>
        )}

        {/* Diet program compliance — day-level badge */}
        {activeDietProgramId && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.068 }}
            className="mb-5 flex items-center gap-2 px-3 py-2.5 rounded-xl"
            style={{
              background: dietPaused ? "var(--layer-1)"
                : dietReport?.day.status === "ecarts" ? "rgba(239,68,68,0.08)"
                : dietReport?.day.status === "conforme" ? "rgba(34,197,94,0.08)"
                : "var(--layer-1)",
              border: `1px solid ${dietPaused ? "var(--border)"
                : dietReport?.day.status === "ecarts" ? "rgba(239,68,68,0.25)"
                : dietReport?.day.status === "conforme" ? "rgba(34,197,94,0.25)" : "var(--border)"}`,
            }}
          >
            <IconStethoscope size={14} stroke={1.7} style={{ color: dietPaused ? "var(--text-muted)"
              : dietReport?.day.status === "ecarts" ? "var(--danger)"
              : dietReport?.day.status === "conforme" ? "var(--ok)" : "var(--text-muted)" }} />
            <span className="text-[12px] font-medium flex-1" style={{
              color: dietPaused ? "var(--text-muted)"
                : dietReport?.day.status === "ecarts" ? "var(--danger)"
                : dietReport?.day.status === "conforme" ? "var(--ok)" : "var(--text-muted)",
            }}>
              {DIET_PROGRAMS[activeDietProgramId].name}
              {" — "}
              {dietPaused
                ? "jour libre, écarts non comptabilisés"
                : dietReport?.day.status === "ecarts"
                  ? `${dietReport.day.violationCount} écart${dietReport.day.violationCount > 1 ? "s" : ""} aujourd'hui`
                  : dietReport?.day.status === "conforme"
                    ? "conforme"
                    : "aucun aliment loggué"}
            </span>
            <button
              type="button"
              onClick={handleToggleDietPause}
              className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded-full"
              style={{
                background: dietPaused ? "rgba(251,191,36,0.15)" : "var(--layer-2)",
                color: dietPaused ? "var(--carbs)" : "var(--text-muted)",
              }}
              aria-label={dietPaused ? "Réactiver le suivi du régime" : "Ne pas suivre le régime aujourd'hui"}
              title={dietPaused ? "Réactiver le suivi aujourd'hui" : "Je ne peux pas suivre le régime aujourd'hui"}
            >
              {dietPaused ? <IconPlayerPlay size={12} stroke={1.8} /> : <IconPlayerPause size={12} stroke={1.8} />}
            </button>
            <button
              type="button"
              onClick={() => setShowDietInfo(true)}
              className="flex-shrink-0 flex items-center justify-center w-6 h-6 rounded-full"
              style={{ background: "var(--layer-2)", color: "var(--text-muted)" }}
              aria-label="Voir les repères du régime"
              title="Voir ce qui est interdit / à favoriser"
            >
              <IconInfoCircle size={13} stroke={1.6} />
            </button>
          </motion.div>
        )}

        {showDietInfo && activeDietProgramId && (
          <DietProgramInfoModal onClose={() => setShowDietInfo(false)} programId={activeDietProgramId} />
        )}

        {/* AI Insight */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.07 }}
          className="mb-5"
        >
          <AIInsightBox type="journal" data={journalInsightData} delay={800} />
        </motion.div>

        {/* Locked wrapper — water + meals + hunger */}
        <div className="relative">
          {/* Lock banner — slim bar above content, no overlay */}
          <AnimatePresence>
            {validated && (
              <motion.div
                initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.22 }}
                className="flex items-center gap-2 mb-4 px-3 py-2 rounded-xl"
                style={{
                  background: "rgba(34,197,94,0.08)",
                  border: "1px solid rgba(34,197,94,0.2)",
                }}
              >
                <IconLock size={14} style={{ color: "var(--ok)", flexShrink: 0 }} />
                <span className="text-[12px] font-medium flex-1" style={{ color: "var(--ok)" }}>
                  Journée verrouillée
                </span>
                <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                  Bouton Modifier ci-dessus
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Invisible interaction blocker when validated */}
          {validated && (
            <div className="absolute inset-0 z-10" style={{ pointerEvents: "auto", cursor: "default" }} />
          )}

          {/* Hydratation : en tête du journal, action rapide la plus fréquente. */}
          <div className="mb-5">
            <WaterTracker
              date={date}
              waterMl={waterMl}
              goalMl={goals.waterMl ?? 2000}
              onUpdate={setWaterMl}
            />
          </div>

          {/* Complements : en haut du journal, a plat (sans carte), juste avant les repas. */}
          <SupplementLogger date={date} onIntakeLogged={fetchMicronutrients} />

          {/* Meal sections — primary action on this page, so it comes right after the
              lock banner instead of after the secondary trackers below. */}
          <div className="space-y-3 mb-5">
            {MEALS.filter((m) => m !== "morning_snack" || morningSnack || entries.some((e) => e.meal === "morning_snack")).map((meal, i) => (
              <motion.div
                key={meal}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.08 + i * 0.05 }}
              >
                <MealSection
                  meal={meal}
                  entries={entries.filter((e) => e.meal === meal)}
                  date={date}
                  lang={lang}
                  photoUrl={mealPhotos[meal]}
                  hunger={mealHunger[meal]}
                  goals={goals}
                  alreadyKcal={Math.round(totals.calories)}
                  onEntriesChange={handleMealChange}
                  onFoodAdded={showToast}
                  onPhotoChange={handlePhotoChange}
                  onHungerChange={handleHungerChange}
                  glucose={glucoseResponses[meal] ?? null}
                  glucoseTarget={glucoseTarget}
                  mealTimeMs={mealAnchorByMeal[meal]?.timeMs ?? null}
                  mealTimeOverridden={mealAnchorByMeal[meal]?.overridden ?? false}
                  onEditMealTime={setMealTimeSheet}
                  dietMealReport={dietReport?.perMeal[meal] ?? null}
                  dietViolationsByEntryId={dietReport?.violationsByEntryId}
                  onDismissViolation={handleDismissViolation}
                />
              </motion.div>
            ))}
          </div>

          {goals.glucoseTracking && (
            <GlucoseDayCard readings={glucoseReadings} dayEndMs={glucose.dayEndMs} syncing={glucose.syncing} onRefresh={glucose.refresh}
              responses={glucoseResponses} goals={goals} onEditMealTime={setMealTimeSheet} />
          )}
          <MealTimeSheet
            meal={mealTimeSheet}
            date={date}
            currentMs={mealTimeSheet ? mealAnchorByMeal[mealTimeSheet]?.timeMs ?? null : null}
            loggedMs={mealTimeSheet ? loggedAnchorByMeal[mealTimeSheet]?.timeMs ?? null : null}
            overridden={mealTimeSheet ? mealAnchorByMeal[mealTimeSheet]?.overridden ?? false : false}
            onSave={saveMealTime}
            onClose={() => setMealTimeSheet(null)}
          />

          {/* Suivis complémentaires — micronutriments, alcool.
              Regroupés et repliés par défaut : ce sont des compléments au journal
              de repas, pas l'action principale de cette page. */}

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.3 }}
            className="glass p-4 mb-5"
          >
            <button
              type="button"
              onClick={() => setTrackersOpen((v) => !v)}
              className="w-full flex items-center justify-between"
            >
              <div className="flex items-center gap-2">
                <IconDroplet size={16} stroke={1.6} style={{ color: "var(--indigo)" }} />
                <div className="text-left">
                  <p className="text-[13px] font-semibold" style={{ color: "var(--text-primary)" }}>Suivis complémentaires</p>
                  <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                    Micronutriments{goals.alcoholTracking ? ", alcool" : ""}
                  </p>
                </div>
              </div>
              {trackersOpen
                ? <IconChevronUp size={16} style={{ color: "var(--text-muted)" }} />
                : <IconChevronDown size={16} style={{ color: "var(--text-muted)" }} />}
            </button>
            <AnimatePresence initial={false}>
              {trackersOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                  style={{ overflow: "hidden" }}
                >
                  <div className="pt-3 space-y-3">
                    <div className="rounded-2xl p-4 overflow-hidden"
                      style={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
                      }}
                    >
                      <MicronutrientTracker date={date} micronutrientData={micronutrientData} onRefresh={fetchMicronutrients} />
                    </div>

                    {goals.alcoholTracking && (
                      <AlcoolTracker
                        date={date}
                        initialDrinks={alcoolDrinks}
                        weeklyGoalUnits={goals.weeklyAlcoolUnitsGoal}
                        onUpdate={setAlcoolDrinks}
                      />
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {/* Micronutrients per meal / food — collapsed by default */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.15 }}
            className="mt-3"
          >
            <MealMicronutrientsPanel entries={entries} micronutrientData={micronutrientData} />
          </motion.div>

          {/* Courbe de la faim : seulement si au moins un repas a une faim notee (saisie dans chaque repas) */}
          {Object.values(mealHunger).some((v) => v != null) && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.35 }}
              className="mt-3"
            >
              <HungerTimeline mealHunger={mealHunger} />
            </motion.div>
          )}
        </div>
      </div>

      {/* Validate modal */}
      <AnimatePresence>
        {showValidateModal && (
          <>
            <motion.div
              key="validate-backdrop"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-40"
              style={{ background: "rgba(0,0,0,0.6)", backdropFilter: "blur(4px)" }}
              onClick={() => setShowValidateModal(false)}
            />
            <motion.div
              key="validate-sheet"
              initial={{ opacity: 0, y: 32 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 32 }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              className="fixed bottom-0 inset-x-0 z-50 rounded-t-2xl p-6 pb-10"
              style={{
                background: "var(--surface-hover)",
                border: "1px solid var(--layer-3)",
                borderBottom: "none",
              }}
            >
              <div className="flex justify-center mb-4">
                <div className="w-10 h-1 rounded-full" style={{ background: "rgba(255,255,255,0.15)" }} />
              </div>
              <div className="flex flex-col items-center gap-1 mb-6">
                <IconTarget size={30} stroke={1.5} style={{ color: "var(--text-secondary)" }} />
                <h2 className="text-[17px] font-bold" style={{ color: "var(--text-primary)" }}>Valider la journée</h2>
                <p className="text-[13px] text-center" style={{ color: "var(--text-muted)" }}>
                  Confirmez que vous avez terminé de saisir vos repas du jour.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 mb-6">
                {[
                  { label: "Calories", val: `${Math.round(totals.calories)} / ${goals.dailyCalories}`, color: "var(--calories)" },
                  { label: "Protéines", val: `${Math.round(totals.proteinG)}g / ${goals.proteinGrams}g`, color: "var(--protein)" },
                  { label: "Glucides",  val: `${Math.round(totals.carbsG)}g / ${goals.carbsGrams}g`,    color: "var(--carbs)" },
                  { label: "Lipides",   val: `${Math.round(totals.fatG)}g / ${goals.fatGrams}g`,        color: "var(--fat)" },
                ].map(({ label, val, color }) => (
                  <div key={label} className="p-3 rounded-xl text-center"
                    style={{ background: "var(--layer-1)", border: "1px solid var(--border)" }}>
                    <p className="text-[12px] tabular-nums font-bold" style={{ color }}>{val}</p>
                    <p className="text-[12px] mt-0.5" style={{ color: "var(--text-muted)" }}>{label}</p>
                  </div>
                ))}
              </div>
              <div className="flex gap-3">
                <button onClick={() => setShowValidateModal(false)}
                  className="flex-1 btn btn-ghost">
                  Annuler
                </button>
                <button onClick={handleValidate} disabled={validating}
                  className="flex-1 btn btn-primary gap-2">
                  {validating
                    ? <IconLoader2 size={14} className="animate-spin" />
                    : <IconCheck size={14} />
                  }
                  Valider
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Voice meal modal — Nutri-IA */}
      <AnimatePresence>
        <LifeNoteModal open={showLife} date={date} onClose={() => setShowLife(false)}
          onSaved={(note) => setLifeNotes((prev) => [...prev, note])} />
        {showVoice && (
          <VoiceMealModal
            date={date}
            onClose={() => setShowVoice(false)}
            onAdded={handleVoiceAdded}
          />
        )}
      </AnimatePresence>

      <LogCalendar date={date} open={showCalendar} refreshKey={calendarKey} onClose={() => setShowCalendar(false)}
        onSelectRange={(from, to) => { setShowCalendar(false); setPeriod({ from, to }); }} />
      {period && (
        <PeriodModal key={`${period.from}-${period.to}`} from={period.from} to={period.to} open onClose={() => setPeriod(null)}
          onSaved={async () => {
              setPeriod(null); setCalendarKey((k) => k + 1);
              try {
                const res = await fetch(`/api/log?date=${date}`);
                if (res.ok) setEntries(((await res.json()) as { dayLog: { entries?: FoodEntry[] } | null }).dayLog?.entries ?? []);
              } catch { /* la page se recharge ci-dessous */ }
              router.refresh();
            }} />
      )}

      {/* Journee type : estimation pour un jour non saisi (pas d'extraction de micronutriments par l'IA) */}
      {showTemplate && (
        <DayTemplateModal date={date} hasEntries={entries.length > 0} onClose={() => setShowTemplate(false)}
          onAdded={async () => {
            setShowTemplate(false);
            try {
              const res = await fetch(`/api/log?date=${date}`);
              if (res.ok) setEntries(((await res.json()) as { dayLog: { entries?: FoodEntry[] } | null }).dayLog?.entries ?? []);
            } catch { /* la page se recharge ci-dessous */ }
            router.refresh();
          }} />
      )}

      {/* Aliments Alternatifs — calorie-matched food substitution tool */}
      {showAlternatives && (
        <AlternativeFoodsModal lang={lang} onClose={() => setShowAlternatives(false)} />
      )}

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key="toast"
            initial={{ opacity: 0, y: 16, scale: 0.95 }}
            animate={{ opacity: 1, y: 0,  scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.95 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-xl"
            style={{
              background: "rgba(30,30,40,0.92)",
              backdropFilter: "blur(12px)",
              border: "1px solid var(--layer-3)",
              whiteSpace: "nowrap",
            }}
          >
            <span className="flex items-center justify-center w-5 h-5 rounded-full"
              style={{ background: "var(--protein)" }}>
              <IconCheck size={11} color="#fff" />
            </span>
            <span className="text-[13px] font-medium" style={{ color: "var(--text-primary)" }}>
              {toast.name}
            </span>
            <span className="text-[12px] font-bold tabular-nums" style={{ color: "var(--calories)" }}>
              {toast.calories} kcal
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
