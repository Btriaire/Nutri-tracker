import type { NutritionGoals } from "./types";

export interface Pause {
  id: string;
  from: string;
  to: string | null; // null = pause sans fin connue
  reason: string;
}

export const RESUME_DAYS = [7, 10, 14] as const;

export interface ResumePlan {
  startDate: string;
  days: number;
  calories: boolean;
}

export interface RestartSuggestion {
  from: string;
  to: string;
  days: number;
  pauseId: string | null;
}

export const MIN_GAP_DAYS = 5;
export const MAX_PAUSE_DAYS = 365;

const DAY_MS = 86400000;
const RE_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

// Convertit une date UTC (mois 1-12) en millisecondes
function utcMs(y: number, month: number, day: number): number {
  if (y >= 100) return Date.UTC(y, month - 1, day);
  const dt = new Date(Date.UTC(2000, month - 1, day));
  dt.setUTCFullYear(y);
  return dt.getTime();
}

function parseUtc(date: string): number {
  const m = RE_ISO.exec(date);
  if (!m) return NaN;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  return utcMs(y, mo, d);
}

// Nombre de jours entiers de a vers b
function dayDiff(a: string, b: string): number {
  if (!isIsoDate(a) || !isIsoDate(b)) return NaN;
  return Math.round((parseUtc(b) - parseUtc(a)) / DAY_MS);
}

function formatUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: string, n: number): string {
  if (!isIsoDate(date) || !Number.isFinite(n)) return date;
  return formatUtc(parseUtc(date) + Math.trunc(n) * DAY_MS);
}

export function isIsoDate(v: unknown): v is string {
  if (typeof v !== "string") return false;
  const m = RE_ISO.exec(v);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const dt = new Date(utcMs(y, mo, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === mo - 1 &&
    dt.getUTCDate() === d
  );
}

export function isPaused(
  pauses: Pick<Pause, "from" | "to">[],
  date: string
): boolean {
  if (!isIsoDate(date)) return false;
  for (const p of pauses) {
    if (!isIsoDate(p.from)) continue;
    if (dayDiff(p.from, date) < 0) continue;
    const to = p.to;
    if (to == null) return true;
    if (!isIsoDate(to)) continue;
    if (dayDiff(date, to) >= 0) return true;
  }
  return false;
}

// Part du plan de reprise appliquee (1 = aucune restriction)
export function resumeShare(
  plan: ResumePlan | null | undefined,
  date: string
): number {
  if (!plan) return 1;
  if (!isIsoDate(date) || !isIsoDate(plan.startDate)) return 1;
  if (!(plan.days > 0)) return 1;
  const d = dayDiff(plan.startDate, date);
  if (!Number.isFinite(d)) return 1;
  if (d < 0) return 1;
  if (d >= plan.days) return 1;
  return d / plan.days;
}

export function applyResume(
  goals: NutritionGoals,
  plan: ResumePlan | null | undefined,
  date: string
): NutritionGoals {
  const share = resumeShare(plan, date);
  if (share === 1) return goals;

  const next: NutritionGoals = { ...goals };

  if (typeof goals.stepsGoal === "number" && Number.isFinite(goals.stepsGoal)) {
    next.stepsGoal =
      Math.round((goals.stepsGoal * (0.6 + 0.4 * share)) / 100) * 100;
  }

  if (plan && plan.calories) {
    const original = goals.dailyCalories;
    if (typeof original === "number" && Number.isFinite(original) && original > 0) {
      const f = 0.9 + 0.1 * share;
      const raw = Math.round((original * f) / 10) * 10;
      const kcal = Math.min(original, Math.max(1200, raw));
      next.dailyCalories = kcal;
      const ratio = kcal / original;
      if (typeof goals.carbsGrams === "number" && Number.isFinite(goals.carbsGrams)) {
        next.carbsGrams = Math.round(goals.carbsGrams * ratio);
      }
      if (typeof goals.fatGrams === "number" && Number.isFinite(goals.fatGrams)) {
        next.fatGrams = Math.round(goals.fatGrams * ratio);
      }
    }
  }

  return next;
}

export function restartSuggestion(
  loggedDates: string[],
  pauses: Pause[],
  plan: ResumePlan | null | undefined,
  today: string
): RestartSuggestion | null {
  if (!isIsoDate(today)) return null;
  if (isPaused(pauses, today)) return null;

  // 2. Pause declaree terminee recemment
  let best: { p: Pause; to: string } | null = null;
  for (const p of pauses) {
    const to = p.to;
    if (to == null) continue;
    const from = p.from;
    if (!isIsoDate(from) || !isIsoDate(to)) continue;
    if (!(to < today)) continue;
    const since = dayDiff(to, today);
    if (since < 1 || since > 3) continue;
    if (plan && isIsoDate(plan.startDate) && plan.startDate > to) continue;
    if (!best || to > best.to || (to === best.to && from > best.p.from)) {
      best = { p, to };
    }
  }
  if (best) {
    const from = best.p.from;
    return {
      from,
      to: best.to,
      days: dayDiff(from, best.to) + 1,
      pauseId: best.p.id,
    };
  }

  // 3. Trou non declare
  const valid = loggedDates.filter((d) => isIsoDate(d) && d <= today);
  if (!valid.some((d) => d < today)) return null;

  const sorted = Array.from(new Set(valid)).sort();
  const last = sorted[sorted.length - 1];
  if (last !== today) sorted.push(today);

  for (let i = sorted.length - 1; i >= 1; i--) {
    const b = sorted[i];
    const a = sorted[i - 1];
    if (a === undefined || b === undefined) break;
    const dist = dayDiff(b, today);
    if (!Number.isFinite(dist) || dist > 3) break;
    const gap = dayDiff(a, b) - 1;
    if (!Number.isFinite(gap) || gap < MIN_GAP_DAYS) continue;

    const from = addDays(a, 1);
    const to = addDays(b, -1);
    if (isPaused(pauses, from) && isPaused(pauses, to)) return null;
    if (plan && isIsoDate(plan.startDate) && plan.startDate > from) return null;
    return { from, to, days: gap, pauseId: null };
  }

  return null;
}

export function sanitizePause(
  input: unknown
): { from: string; to: string | null; reason: string } | null {
  if (typeof input !== "object" || input === null) return null;
  const o = input as Record<string, unknown>;

  const fromRaw = o.from;
  if (!isIsoDate(fromRaw)) return null;
  const from = fromRaw;

  let to: string | null = null;
  const toRaw = o.to;
  if (toRaw !== null && toRaw !== undefined) {
    if (!isIsoDate(toRaw)) return null;
    const d = dayDiff(from, toRaw);
    if (!Number.isFinite(d) || d < 0) return null;
    if (d + 1 > MAX_PAUSE_DAYS) return null;
    to = toRaw;
  }

  let reason = "";
  if (typeof o.reason === "string") {
    reason = o.reason.trim().slice(0, 80);
  }

  return { from, to, reason };
}

export function sanitizeResume(
  input: unknown,
  today: string
): ResumePlan | null {
  if (typeof input !== "object" || input === null) return null;
  const o = input as Record<string, unknown>;

  const daysRaw = o.days;
  if (typeof daysRaw !== "number") return null;
  if (!(RESUME_DAYS as readonly number[]).includes(daysRaw)) return null;
  const calories = typeof o.calories === "boolean" ? o.calories : true;

  return { startDate: today, days: daysRaw, calories };
}
