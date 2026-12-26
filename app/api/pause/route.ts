import { NextRequest, NextResponse } from "next/server";
import { FieldPath, FieldValue } from "firebase-admin/firestore";
import { format, subDays } from "date-fns";
import { nanoid } from "nanoid";
import { getSession } from "@/app/lib/session";
import { getAdminFirestore } from "@/app/lib/firebase-admin";
import { loadPauses } from "@/app/lib/pause-store";
import { addDays, isIsoDate, isPaused, restartSuggestion, sanitizePause, sanitizeResume, type Pause } from "@/app/lib/pause";
import { isEstimatedEntry } from "@/app/lib/day-status";
import type { UserProfile, DayLog, FitnessDay } from "@/app/lib/types";

export const dynamic = "force-dynamic";

// GET: récupère les pauses, le plan de reprise et le bilan
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const U = `users/${session.userId}`;
  const today = format(new Date(), "yyyy-MM-dd");
  const db = getAdminFirestore();

  const from120 = format(subDays(new Date(), 120), "yyyy-MM-dd");
  const from200 = format(subDays(new Date(), 200), "yyyy-MM-dd");

  const [pauses, profileSnap, foodSnap, fitSnap, faceSnap, eyeSnap] = await Promise.all([
    loadPauses(session.userId),
    db.doc(U).get(),
    db.collection(`${U}/foodLog`).where(FieldPath.documentId(), ">=", from120).where(FieldPath.documentId(), "<=", today).select("entries").get(),
    db.collection(`${U}/fitnessData`).where(FieldPath.documentId(), ">=", from200).where(FieldPath.documentId(), "<=", today).select("withings", "googleFit").get(),
    db.collection(`${U}/faceScans`).orderBy("date", "desc").limit(1).select("date").get(),
    db.collection(`${U}/eyeScans`).orderBy("date", "desc").limit(1).select("date").get(),
  ]);

  // Dates avec au moins une entrée réelle (non estimée)
  const loggedDates = foodSnap.docs
    .filter((d) => {
      const entries = d.data().entries as DayLog["entries"] | undefined;
      return Array.isArray(entries) && entries.some((e) => !isEstimatedEntry(e));
    })
    .map((d) => d.id);

  const resume = (profileSnap.data() as UserProfile | undefined)?.resume ?? null;
  const suggestion = restartSuggestion(loggedDates, pauses, resume, today);
  const active = pauses.find((p) => isPaused([p], today)) ?? null;

  // Poids en ordre croissant
  const weights = fitSnap.docs
    .map((d) => {
      const data = d.data() as FitnessDay;
      const kg = data.withings?.weightKg ?? data.googleFit?.weightKg;
      return typeof kg === "number" ? { date: d.id, kg } : null;
    })
    .filter((w): w is { date: string; kg: number } => w !== null)
    .sort((a, b) => a.date.localeCompare(b.date));

  const ref = active?.from ?? suggestion?.from ?? null;
  const bilan = ref
    ? {
        weightBefore: [...weights].reverse().find((w) => w.date < ref)?.kg ?? null,
        weightNow: [...weights].reverse().find((w) => w.date >= ref)?.kg ?? null,
        lastFace: (faceSnap.docs[0]?.data() as { date?: string } | undefined)?.date ?? null,
        lastEye: (eyeSnap.docs[0]?.data() as { date?: string } | undefined)?.date ?? null,
      }
    : null;

  return NextResponse.json({ today, pauses, resume, active, suggestion, bilan });
}

// POST: déclare une pause ou planifie une reprise
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const U = `users/${session.userId}`;
  const today = format(new Date(), "yyyy-MM-dd");
  const db = getAdminFirestore();

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Action inconnue." }, { status: 400 });

  const action = (body as Record<string, unknown>).action;

  if (action === "declare") {
    const p = sanitizePause(body as Record<string, unknown>);
    if (!p) return NextResponse.json({ error: "Dates de pause invalides." }, { status: 400 });

    const pauses = await loadPauses(session.userId);
    const overlap = pauses.some(
      (existing) => existing.from <= (p.to ?? "9999-12-31") && (existing.to ?? "9999-12-31") >= p.from
    );
    if (overlap) return NextResponse.json({ error: "Une pause couvre déjà ces dates." }, { status: 409 });

    const id = nanoid(12);
    await db.doc(`${U}/pauses/${id}`).set({
      from: p.from,
      to: p.to,
      reason: p.reason,
      createdAt: FieldValue.serverTimestamp(),
    });
    return NextResponse.json({ ok: true, id });
  }

  if (action === "resume") {
    const plan = sanitizeResume(body as Record<string, unknown>, today);
    if (!plan) return NextResponse.json({ error: "Dates de pause invalides." }, { status: 400 });

    const pauses = await loadPauses(session.userId);
    const batch = db.batch();
    const pauseId = (body as Record<string, unknown>).pauseId;

    if (typeof pauseId === "string") {
      if (!/^[\w-]{1,40}$/.test(pauseId)) return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
      const pause = pauses.find((p) => p.id === pauseId);
      if (!pause) return NextResponse.json({ error: "Action inconnue." }, { status: 404 });

      if (isPaused([pause], today)) {
        if (pause.from === today) {
          batch.delete(db.doc(`${U}/pauses/${pauseId}`));
        } else {
          batch.update(db.doc(`${U}/pauses/${pauseId}`), { to: addDays(today, -1) });
        }
      }
    } else if (isIsoDate((body as Record<string, unknown>).from as string) && isIsoDate((body as Record<string, unknown>).to as string)) {
      const p = sanitizePause({ from: (body as Record<string, unknown>).from, to: (body as Record<string, unknown>).to, reason: "" });
      if (!p || p.to === null || p.to >= today) return NextResponse.json({ error: "Dates de pause invalides." }, { status: 400 });

      // Une pause declaree couvre deja une partie de l'absence : on fusionne en une seule.
      const pTo = p.to;
      const merged = pauses.filter((e) => e.from <= pTo && (e.to ?? "9999-12-31") >= p.from);
      merged.forEach((e) => batch.delete(db.doc(`${U}/pauses/${e.id}`)));
      p.from = [p.from, ...merged.map((e) => e.from)].sort()[0];
      p.reason = merged.find((e) => e.reason)?.reason ?? "";

      const id = nanoid(12);
      batch.set(db.doc(`${U}/pauses/${id}`), {
        from: p.from,
        to: p.to,
        reason: p.reason,
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    batch.set(db.doc(U), { resume: plan }, { merge: true });
    await batch.commit();
    return NextResponse.json({ ok: true, resume: plan });
  }

  return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
}

// DELETE: supprime une pause ou le plan de reprise
export async function DELETE(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const U = `users/${session.userId}`;
  const db = getAdminFirestore();
  const params = req.nextUrl.searchParams;
  const id = params.get("id");
  const resumeFlag = params.get("resume");

  if (id) {
    if (!/^[\w-]{1,40}$/.test(id)) return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
    await db.doc(`${U}/pauses/${id}`).delete();
  } else if (resumeFlag === "1") {
    await db.doc(U).set({ resume: FieldValue.delete() }, { merge: true });
  } else {
    return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
