export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { getSession } from "@/app/lib/session";
import { getAdminFirestore } from "@/app/lib/firebase-admin";
import { defaultGoals } from "@/app/lib/nutrition";
import type { DayLog, FoodEntry, UserProfile, TrackedNutrients, DietProgramPrefs } from "@/app/lib/types";
import { applyResume, isIsoDate } from "@/app/lib/pause";
import { normalizeEntries } from "@/app/lib/food-entry";
import LogClient from "../LogClient";
import type { EggProgramPrefs } from "@/app/lib/egg-diet";

function serializeDayLog(raw: DayLog): DayLog {
  return {
    ...raw,
    updatedAt: { seconds: raw.updatedAt?.seconds ?? 0, nanoseconds: 0 } as DayLog["updatedAt"],
    entries: normalizeEntries(raw.entries).map((e: FoodEntry) => ({
      ...e,
      loggedAt: { seconds: e.loggedAt?.seconds ?? 0, nanoseconds: 0 } as FoodEntry["loggedAt"],
    })),
  };
}

interface Props {
  params: Promise<{ date: string }>;
}

export default async function LogDatePage({ params }: Props) {
  const { date } = await params;
  if (!isIsoDate(date)) redirect("/log");

  const session = await getSession();
  if (!session) redirect("/login");
  const userId = session.userId;
  let dayLog: DayLog | null = null;
  let goals = defaultGoals();
  let lang: "fr" | "en" = "fr";
  let trackedNutrients: TrackedNutrients | undefined = undefined;
  let dietProgram: DietProgramPrefs | undefined = undefined;
  let morningSnack = false;
  let eggProgram: EggProgramPrefs | null = null;

  try {
    const db = getAdminFirestore();
    const [logSnap, profileSnap] = await Promise.all([
      db.doc(`users/${userId}/foodLog/${date}`).get(),
      db.doc(`users/${userId}`).get(),
    ]);
    if (logSnap.exists) dayLog = serializeDayLog(logSnap.data() as DayLog);
    if (profileSnap.exists) {
      const profile = profileSnap.data() as UserProfile;
      goals             = applyResume(profile.goals ?? defaultGoals(), profile.resume, date);
      lang              = profile.lang ?? "fr";
      trackedNutrients  = profile.chartPrefs?.trackedNutrients;
      dietProgram       = profile.dietProgram;
      morningSnack      = !!profile.mealSlots?.morningSnack;
      eggProgram        = profile.eggProgram ?? null;
    }
  } catch (e) {
    console.error("Firestore error:", e);
  }

  return <LogClient date={date} initialLog={dayLog} goals={goals} lang={lang} trackedNutrients={trackedNutrients} dietProgram={dietProgram} morningSnack={morningSnack} eggProgram={eggProgram} />;
}
