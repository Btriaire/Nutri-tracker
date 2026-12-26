import { NextResponse } from "next/server";
import { getAdminFirestore } from "@/app/lib/firebase-admin";
import { getSession } from "@/app/lib/session";
import { isIsoDate } from "@/app/lib/pause";
import type { AlcoolDrink } from "@/app/lib/types";

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  const { date, alcoolDrinks } = body as { date: string; alcoolDrinks: AlcoolDrink[] };

  if (!isIsoDate(date)) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  if (!Array.isArray(alcoolDrinks) || alcoolDrinks.length > 50) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  for (const drink of alcoolDrinks) {
    if (
      typeof drink !== "object" ||
      drink === null ||
      !Number.isFinite(drink.ml) ||
      !Number.isFinite(drink.abv) ||
      !Number.isFinite(drink.units) ||
      !Number.isFinite(drink.kcal) ||
      drink.ml < 0 ||
      drink.abv < 0 ||
      drink.units < 0 ||
      drink.kcal < 0
    ) {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }
  }

  const db = getAdminFirestore();
  const ref = db.doc(`users/${session.userId}/foodLog/${date}`);
  await ref.set({ date, alcoolDrinks, updatedAt: new Date() }, { merge: true });

  return NextResponse.json({ ok: true, alcoolDrinks });
}
