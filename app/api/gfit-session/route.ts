import { isIsoDate } from "@/app/lib/pause";
import { getSession } from "@/app/lib/session";
import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminFirestore } from "@/app/lib/firebase-admin";

export const dynamic = "force-dynamic";

// PATCH — persist user edits for a Google Fit session.
// Edits stored in fitnessData/{date} under sessionEdits.{sessionId}.*
// This field is NEVER touched by the sync process.
export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const USER = session.userId;
  let body: { date: string; sessionId: string; name?: string; calories?: number | null; durationMin?: number };
  try { body = await req.json() as typeof body; }
  catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const { date, sessionId } = body;
  if (!isIsoDate(date) || typeof sessionId !== "string" || !sessionId)
    return NextResponse.json({ error: "Missing/invalid date or sessionId" }, { status: 400 });

  // Objet imbrique + merge : une cle avec un point ("a.b") reste une seule cle.
  const update: Record<string, unknown> = {};
  if (body.name        !== undefined) update.name        = body.name;
  if (body.calories    !== undefined) update.calories    = body.calories ?? FieldValue.delete();
  if (body.durationMin !== undefined) update.durationMin = body.durationMin;

  if (Object.keys(update).length === 0)
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });

  const db  = getAdminFirestore();
  const ref = db.doc(`users/${USER}/fitnessData/${date}`);

  await ref.set({ date, sessionEdits: { [sessionId]: update } }, { merge: true });

  return NextResponse.json({ ok: true });
}
