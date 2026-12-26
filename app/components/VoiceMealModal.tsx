"use client";

import Glyph from "@/app/components/Glyph";
import { useRef, useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { IconX, IconSparkles, IconCheck, IconPlus, IconMinus, IconMicrophone, IconPlayerStopFilled } from "@tabler/icons-react";
import type { FoodSearchResult, MealType } from "@/app/lib/types";

// ─── Types ──────────────────────────────────────────────────────────────────

interface Per100g {
  calories: number;
  proteinG: number;
  carbsG:   number;
  fatG:     number;
  fiberG:   number;
}

interface VoiceItem {
  result:   FoodSearchResult;
  per100g:  Per100g;
  grams:    number;
  meal:     MealType;
  selected: boolean;
}

interface Props {
  date:     string;
  onAdded:  () => void;
  onClose:  () => void;
}

// Minimal Web Speech API typings (not in lib.dom for all targets)
interface SpeechResultAlt { transcript: string }
interface SpeechResult { 0: SpeechResultAlt; isFinal: boolean; length: number }
interface SpeechEvent { resultIndex: number; results: { length: number; [i: number]: SpeechResult } }
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

const MEAL_META: Record<MealType, { label: string; emoji: string; color: string }> = {
  breakfast: { label: "Petit-déj",  emoji: "egg", color: "var(--carbs)" },
  morning_snack: { label: "Coll. matin", emoji: "apple", color: "var(--fiber)" },
  lunch:     { label: "Déjeuner",   emoji: "salad", color: "var(--fiber)" },
  dinner:    { label: "Dîner",      emoji: "tools-kitchen-2", color: "var(--protein)" },
  snacks:    { label: "Collation",  emoji: "apple", color: "var(--calories)" },
};
const MEAL_ORDER: MealType[] = ["breakfast", "lunch", "dinner", "snacks"];

const ACCENT = "var(--fiber)"; // Nutri-IA green

function defaultMealFromTime(): MealType {
  const h = new Date().getHours();
  if (h < 11) return "breakfast";
  if (h < 15) return "lunch";
  if (h < 18) return "snacks";
  return "dinner";
}

// ─── Stacked macro bar ────────────────────────────────────────────────────────

function MacroBar({ proteinG, carbsG, fatG, height = 5 }: { proteinG: number; carbsG: number; fatG: number; height?: number }) {
  const totalCal = proteinG * 4 + carbsG * 4 + fatG * 9;
  const r = height / 2;
  if (totalCal <= 0) return (
    <svg viewBox="0 0 200 6" width="100%" height={height} style={{ display: "block" }}>
      <rect x={0} y={0} width={200} height={6} rx={r} fill="var(--layer-2)" />
    </svg>
  );
  const pP = (proteinG * 4 / totalCal) * 200;
  const pC = (carbsG   * 4 / totalCal) * 200;
  const pF = (fatG     * 9 / totalCal) * 200;
  return (
    <svg viewBox="0 0 200 6" width="100%" height={height} style={{ display: "block" }}>
      <rect x={0} y={0} width={200} height={6} rx={r} fill="var(--layer-2)" />
      <rect x={0}       y={0} width={pP} height={6} rx={r} fill="#3b82f6" />
      <rect x={pP}      y={0} width={pC} height={6}        fill="var(--carbs)" />
      <rect x={pP + pC} y={0} width={pF} height={6}        fill="var(--protein)" />
      <rect x={200 - r} y={0} width={r}  height={6} rx={r} fill="var(--protein)" />
    </svg>
  );
}

// ─── Pulsing mic orb ────────────────────────────────────────────────────────

function MicOrb({ active }: { active: boolean }) {
  return (
    <div className="relative flex items-center justify-center" style={{ width: 96, height: 96 }}>
      {active && [0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="absolute rounded-full"
          style={{ width: 96, height: 96, border: `2px solid ${ACCENT}` }}
          initial={{ scale: 0.6, opacity: 0.5 }}
          animate={{ scale: 1.5, opacity: 0 }}
          transition={{ duration: 1.8, repeat: Infinity, delay: i * 0.6, ease: "easeOut" }}
        />
      ))}
      <motion.div
        className="rounded-full flex items-center justify-center"
        style={{ width: 72, height: 72, background: active ? ACCENT : `color-mix(in srgb, ${ACCENT} 13%, transparent)`, boxShadow: active ? `0 0 28px color-mix(in srgb, ${ACCENT} 40%, transparent)` : "none" }}
        animate={active ? { scale: [1, 1.08, 1] } : { scale: 1 }}
        transition={{ duration: 1.2, repeat: active ? Infinity : 0, ease: "easeInOut" }}
      >
        {active
          ? <IconPlayerStopFilled size={28} style={{ color: "#fff" }} />
          : <IconMicrophone size={30} style={{ color: ACCENT }} />}
      </motion.div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function VoiceMealModal({ date, onAdded, onClose }: Props) {
  type Phase = "idle" | "analyzing" | "results" | "saving";

  const [phase,      setPhase]      = useState<Phase>("idle");
  const [transcript, setTranscript] = useState("");
  const [listening,  setListening]  = useState(false);
  const [supported,  setSupported]  = useState(true);
  const [items,      setItems]      = useState<VoiceItem[]>([]);
  const [error,      setError]      = useState<string | null>(null);

  const recogRef      = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef("");

  // ── Init speech recognition ──────────────────────────────────────────────
  useEffect(() => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) { setSupported(false); return; }

    const recog = new Ctor();
    recog.lang = "fr-FR";
    recog.continuous = true;
    recog.interimResults = true;

    recog.onresult = (e: SpeechEvent) => {
      let full = "";
      for (let i = 0; i < e.results.length; i++) {
        full += e.results[i][0].transcript;
      }
      const text = full.trim();
      transcriptRef.current = text;
      setTranscript(text);
    };
    recog.onerror = (e) => {
      if (e.error !== "no-speech" && e.error !== "aborted") {
        setError("Micro indisponible — vous pouvez taper votre repas ci-dessous");
      }
      setListening(false);
    };
    recog.onend = () => setListening(false);

    recogRef.current = recog;
    return () => { try { recog.stop(); } catch {} };
  }, []);

  const startListening = useCallback(() => {
    setError(null);
    const recog = recogRef.current;
    if (!recog) { setSupported(false); return; }
    try {
      recog.start();
      setListening(true);
    } catch { /* already started */ }
  }, []);

  const stopListening = useCallback(() => {
    try { recogRef.current?.stop(); } catch {}
    setListening(false);
  }, []);

  // ── Scale per100g → grams ──────────────────────────────────────────────────
  const scale = (it: VoiceItem) => {
    const f = it.grams / 100;
    const p = it.per100g;
    return {
      calories: Math.round(p.calories * f),
      proteinG: Math.round(p.proteinG * f * 10) / 10,
      carbsG:   Math.round(p.carbsG   * f * 10) / 10,
      fatG:     Math.round(p.fatG     * f * 10) / 10,
      fiberG:   Math.round(p.fiberG   * f * 10) / 10,
    };
  };

  // ── Analyze transcript ─────────────────────────────────────────────────────
  const analyze = async () => {
    const text = (transcriptRef.current || transcript).trim();
    if (!text) { setError("Dites ou écrivez d'abord votre repas"); return; }
    stopListening();
    setPhase("analyzing");
    setError(null);
    try {
      const res = await fetch("/api/food/voice", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ text, defaultMeal: defaultMealFromTime() }),
      });
      if (!res.ok) throw new Error("api");
      const data = await res.json() as {
        results: { result: FoodSearchResult; meal: MealType; per100g: Per100g; grams: number }[];
      };
      const detected = data.results ?? [];
      if (detected.length === 0) {
        setError("Aucun aliment reconnu — reformulez (ex: « 150g de poulet et du riz »)");
        setPhase("idle");
        return;
      }
      setItems(detected.map((d) => ({
        result:   d.result,
        per100g:  d.per100g,
        grams:    d.grams,
        meal:     d.meal,
        selected: true,
      })));
      setPhase("results");
    } catch {
      setError("Erreur d'analyse — vérifiez votre connexion");
      setPhase("idle");
    }
  };

  // ── Item edits ──────────────────────────────────────────────────────────────
  const adjustGrams = (idx: number, delta: number) =>
    setItems((prev) => prev.map((it, i) => i !== idx ? it : { ...it, grams: Math.max(5, it.grams + delta) }));
  const setGrams = (idx: number, g: number) =>
    setItems((prev) => prev.map((it, i) => i !== idx ? it : { ...it, grams: Math.max(5, Math.min(2000, g || 5)) }));
  const toggleSelect = (idx: number) =>
    setItems((prev) => prev.map((it, i) => i !== idx ? it : { ...it, selected: !it.selected }));
  const cycleMeal = (idx: number) =>
    setItems((prev) => prev.map((it, i) => {
      if (i !== idx) return it;
      const next = MEAL_ORDER[(MEAL_ORDER.indexOf(it.meal) + 1) % MEAL_ORDER.length];
      return { ...it, meal: next };
    }));

  const selected = items.filter((it) => it.selected);
  const totals   = selected.reduce((acc, it) => {
    const n = scale(it);
    return { calories: acc.calories + n.calories, proteinG: acc.proteinG + n.proteinG, carbsG: acc.carbsG + n.carbsG, fatG: acc.fatG + n.fatG };
  }, { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 });

  // ── Save ──────────────────────────────────────────────────────────────────
  const handleAdd = async () => {
    setPhase("saving");
    try {
      for (const item of selected) {
        const n = scale(item);
        await fetch("/api/log", {
          method:  "POST",
          headers: { "Content-Type": "application/json" },
          body:    JSON.stringify({
            date,
            entry: {
              meal:         item.meal,
              foodId:       item.result.id,
              source:       item.result.source,
              name:         item.result.name,
              servingGrams: item.grams,
              servingQty:   1,
              servingUnit:  "portion",
              servingLabel: `${item.grams}g`,
              nutrition:    n,
            },
          }),
        });
      }
      onAdded();
    } catch {
      setError("Erreur lors de l'ajout");
      setPhase("results");
    }
  };

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <>
      <motion.div
        key="vm-backdrop"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        className="fixed inset-0 z-40"
        style={{ background: "rgba(0,0,0,0.72)", backdropFilter: "blur(6px)" }}
        onClick={onClose}
      />

      <motion.div
        key="vm-sheet"
        initial={{ opacity: 0, y: 44 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 44 }}
        transition={{ type: "spring", damping: 28, stiffness: 300 }}
        className="fixed bottom-0 inset-x-0 z-50 rounded-t-2xl flex flex-col mx-auto"
        style={{
          background: "var(--surface-hover)", border: "1px solid var(--layer-3)",
          borderBottom: "none", maxHeight: "88vh", maxWidth: "32rem",
        }}
      >
        {/* Handle */}
        <div className="flex justify-center pt-3 pb-1 flex-shrink-0">
          <div className="w-10 h-1 rounded-full" style={{ background: "rgba(255,255,255,0.15)" }} />
        </div>

        {/* Header */}
        <div className="flex items-center gap-3 px-5 pb-3 flex-shrink-0" style={{ borderBottom: "1px solid var(--layer-2)" }}>
          <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: `color-mix(in srgb, ${ACCENT} 13%, transparent)` }}>
            <IconSparkles size={16} style={{ color: ACCENT }} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[14px] font-semibold" style={{ color: "var(--text-primary)" }}>Dicter mon repas</p>
            <p className="text-[12px]" style={{ color: "var(--text-muted)" }}>Nutri-IA · reconnaissance vocale</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0"
            style={{ background: "var(--layer-2)", color: "var(--text-muted)" }}>
            <IconX size={15} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">

          {/* ── IDLE: capture ── */}
          {phase === "idle" && (
            <div className="flex flex-col items-center">
              <AnimatePresence>
                {error && (
                  <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                    className="mb-4 w-full px-4 py-3 rounded-xl text-[13px]"
                    style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", color: "var(--danger)" }}>
                    {error}
                  </motion.div>
                )}
              </AnimatePresence>

              {supported && (
                <button onClick={listening ? stopListening : startListening} className="mt-2 mb-1 active:scale-95 transition-transform">
                  <MicOrb active={listening} />
                </button>
              )}
              <p className="text-[13px] font-medium text-center mt-2" style={{ color: "var(--text-primary)" }}>
                {listening ? "À l'écoute… parlez" : supported ? "Touchez le micro et décrivez votre repas" : "Tapez votre repas ci-dessous"}
              </p>
              <p className="text-[12px] text-center mt-1 px-4" style={{ color: "var(--text-muted)" }}>
                Ex : « Ce midi, 150g de poulet rôti, du riz et une pomme »
              </p>

              {/* Editable transcript */}
              <textarea
                value={transcript}
                onChange={(e) => { setTranscript(e.target.value); transcriptRef.current = e.target.value; }}
                placeholder="Votre repas apparaît ici — vous pouvez corriger le texte…"
                rows={3}
                className="w-full mt-4 px-3 py-2.5 rounded-xl text-[13px] outline-none resize-none"
                style={{ background: "var(--layer-2)", border: `1px solid ${listening ? `color-mix(in srgb, ${ACCENT} 33%, transparent)` : "var(--border)"}`, color: "var(--text-primary)" }}
              />

              <button
                onClick={analyze}
                disabled={!transcript.trim()}
                className="w-full mt-3 flex items-center justify-center gap-2 py-3 rounded-xl text-[14px] font-semibold transition-all active:scale-[0.98] disabled:opacity-40"
                style={{ background: ACCENT, color: "var(--bg)", boxShadow: transcript.trim() ? `0 4px 20px color-mix(in srgb, ${ACCENT} 21%, transparent)` : "none" }}>
                <IconSparkles size={16} /> Analyser avec Nutri-IA
              </button>
            </div>
          )}

          {/* ── ANALYZING ── */}
          {phase === "analyzing" && (
            <div className="flex flex-col items-center py-8 gap-5">
              <MicOrb active />
              <div className="text-center">
                <p className="text-[14px] font-semibold" style={{ color: "var(--text-primary)" }}>Analyse en cours…</p>
                <p className="text-[12px] mt-1 px-6" style={{ color: "var(--text-muted)" }}>Nutri-IA identifie vos aliments</p>
              </div>
              <div className="w-full space-y-2">
                {[100, 85, 70].map((w, i) => (
                  <motion.div key={i} initial={{ opacity: 0 }} animate={{ opacity: [0.4, 0.7, 0.4] }}
                    transition={{ delay: i * 0.12, duration: 1.4, repeat: Infinity }}
                    className="h-[58px] rounded-xl" style={{ background: "var(--layer-1)", width: `${w}%` }} />
                ))}
              </div>
            </div>
          )}

          {/* ── RESULTS / SAVING ── */}
          {(phase === "results" || phase === "saving") && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>
                  <Glyph name="sparkles" /> {items.length} aliment{items.length > 1 ? "s" : ""} reconnu{items.length > 1 ? "s" : ""}
                </span>
                <button onClick={() => { setPhase("idle"); setItems([]); }}
                  className="text-[12px] px-2 py-0.5 rounded-md" style={{ background: "var(--layer-3)", color: "var(--text-muted)" }}>
                  Recommencer
                </button>
              </div>

              <AnimatePresence>
                {error && (
                  <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                    className="mb-3 px-4 py-3 rounded-xl text-[13px]"
                    style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", color: "var(--danger)" }}>
                    {error}
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="space-y-2 mb-4">
                {items.map((item, idx) => {
                  const n = scale(item);
                  const isSaving = phase === "saving";
                  const mm = MEAL_META[item.meal];
                  return (
                    <motion.div key={idx} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.06, duration: 0.25 }}
                      className="rounded-xl p-3"
                      style={{
                        background: item.selected ? `color-mix(in srgb, ${ACCENT} 5%, transparent)` : "rgba(255,255,255,0.025)",
                        border: `1px solid ${item.selected ? `color-mix(in srgb, ${ACCENT} 21%, transparent)` : "var(--layer-2)"}`,
                        opacity: isSaving ? 0.65 : 1,
                      }}>
                      <div className="flex items-start gap-3">
                        {/* Checkbox */}
                        <button onClick={() => !isSaving && toggleSelect(idx)}
                          className="mt-0.5 w-5 h-5 rounded-md flex-shrink-0 flex items-center justify-center transition-all"
                          style={{ background: item.selected ? ACCENT : "var(--layer-2)", border: `1.5px solid ${item.selected ? ACCENT : "rgba(255,255,255,0.18)"}` }}>
                          {item.selected && <IconCheck size={11} style={{ color: "#fff" }} />}
                        </button>

                        <div className="flex-1 min-w-0">
                          <p className="text-[13px] font-medium leading-snug truncate" style={{ color: "var(--text-primary)" }}>
                            {item.result.name}
                          </p>
                          {/* Meal badge — tap to cycle */}
                          <button onClick={() => !isSaving && cycleMeal(idx)}
                            className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[12px] font-medium transition-all active:scale-95"
                            style={{ background: `color-mix(in srgb, ${mm.color} 12%, transparent)`, border: `1px solid color-mix(in srgb, ${mm.color} 33%, transparent)`, color: mm.color }}>
                            <span><Glyph name={mm.emoji} /></span>{mm.label}
                          </button>
                          <div className="mt-1.5"><MacroBar proteinG={n.proteinG} carbsG={n.carbsG} fatG={n.fatG} /></div>
                          <p className="text-[12px] mt-1" style={{ color: "var(--text-muted)" }}>
                            P&nbsp;{n.proteinG}g&ensp;G&nbsp;{n.carbsG}g&ensp;L&nbsp;{n.fatG}g
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1 flex-shrink-0">
                          <span className="text-[15px] font-bold tabular-nums leading-none" style={{ color: ACCENT }}>{n.calories}</span>
                          <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>kcal</span>
                          <div className="flex items-center gap-1 mt-0.5">
                            <button onClick={() => !isSaving && adjustGrams(idx, -10)} className="w-5 h-5 rounded-md flex items-center justify-center"
                              style={{ background: "var(--layer-2)", color: "var(--text-muted)" }}><IconMinus size={9} /></button>
                            <input type="number" value={item.grams}
                              onChange={(e) => !isSaving && setGrams(idx, parseInt(e.target.value))}
                              className="w-11 text-center text-[12px] rounded-md tabular-nums outline-none"
                              style={{ background: "var(--layer-2)", border: "1px solid var(--layer-3)", color: "var(--text-secondary)", padding: "2px 3px" }}
                              disabled={isSaving} />
                            <button onClick={() => !isSaving && adjustGrams(idx, 10)} className="w-5 h-5 rounded-md flex items-center justify-center"
                              style={{ background: "var(--layer-2)", color: "var(--text-muted)" }}><IconPlus size={9} /></button>
                            <span className="text-[12px]" style={{ color: "var(--text-muted)" }}>g</span>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom action bar */}
        <AnimatePresence>
          {(phase === "results" || phase === "saving") && selected.length > 0 && (
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
              className="flex-shrink-0 px-5 pt-3 pb-8" style={{ borderTop: "1px solid var(--layer-2)" }}>
              <button onClick={handleAdd} disabled={phase === "saving"}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl text-[14px] font-semibold transition-all active:scale-[0.98]"
                style={{ background: phase === "saving" ? `color-mix(in srgb, ${ACCENT} 44%, transparent)` : ACCENT, color: "var(--bg)", boxShadow: phase !== "saving" ? `0 4px 20px color-mix(in srgb, ${ACCENT} 21%, transparent)` : "none" }}>
                {phase === "saving" ? (
                  <><motion.span animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}><Glyph name="hourglass" /></motion.span> Ajout en cours…</>
                ) : (
                  <><IconCheck size={16} stroke={2.5} /> Ajouter {selected.length} aliment{selected.length > 1 ? "s" : ""} · {totals.calories} kcal</>
                )}
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {(phase === "idle" || phase === "analyzing") && <div className="flex-shrink-0" style={{ height: 24 }} />}
      </motion.div>
    </>
  );
}
