import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/app/lib/session";
import { getAdminFirestore } from "@/app/lib/firebase-admin";
import { defaultGoals } from "@/app/lib/nutrition";
import type { UserProfile } from "@/app/lib/types";
import { Timestamp } from "firebase-admin/firestore";
import { sanitizeMealShares, DEFAULT_MEAL_SHARES } from "@/app/lib/meal-shares";
import { pickGoals, pickProfile } from "@/app/lib/goals-input";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getAdminFirestore();
  const doc = await db.doc(`users/${session.userId}`).get();

  if (!doc.exists) {
    return NextResponse.json({ goals: defaultGoals(), mealShares: DEFAULT_MEAL_SHARES, isOwner: session.userId === "owner" });
  }

  const profile = doc.data() as UserProfile;
  return NextResponse.json({
    goals:       profile.goals       ?? defaultGoals(),
    chartPrefs:  profile.chartPrefs  ?? null,
    photoUrl:    profile.photoUrl    ?? null,
    displayName: profile.displayName ?? null,
    dietProgram: profile.dietProgram ?? null,
    mealSlots:   profile.mealSlots   ?? null,
    eggProgram:  profile.eggProgram  ?? null,
    mealShares:  profile.mealShares ?? DEFAULT_MEAL_SHARES,
    isOwner:     session.userId === "owner",
  });
}

// PATCH for top-level profile fields (e.g. chartPrefs)
export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = pickProfile(await req.json().catch(() => null));
  if (!body || Object.keys(body).length === 0) {
    return NextResponse.json({ error: "Données invalides." }, { status: 400 });
  }

  if ("mealShares" in body) {
    const ms = sanitizeMealShares(body.mealShares);
    if (!ms) return NextResponse.json({ error: "Répartition invalide : pourcentages entiers dont le total fait 100." }, { status: 400 });
    body.mealShares = ms;
  }

  const db = getAdminFirestore();
  await db.doc(`users/${session.userId}`).set(body, { merge: true });
  return NextResponse.json({ ok: true });
}

export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const updates = pickGoals(await req.json().catch(() => null));
  if (!updates) {
    return NextResponse.json({ error: "Données invalides." }, { status: 400 });
  }

  const db = getAdminFirestore();
  const ref = db.doc(`users/${session.userId}`);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const existing = snap.exists ? (snap.data() as UserProfile) : {
      email: session.email,
      displayName: session.name,
      lang: "fr" as const,
      createdAt: Timestamp.now(),
      goals: defaultGoals(),
      integrations: {
        googleFit: { connected: false, lastSyncedAt: null },
        withings:  { connected: false, lastSyncedAt: null },
      },
    };

    tx.set(ref, {
      ...existing,
      goals: { ...existing.goals, ...updates },
    }, { merge: true });
  });

  const snap = await ref.get();
  return NextResponse.json({ goals: (snap.data() as UserProfile).goals });
}
