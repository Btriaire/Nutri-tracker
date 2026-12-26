import { getAdminFirestore } from "@/app/lib/firebase-admin";
import type { Pause } from "@/app/lib/pause";

export async function loadPauses(userId: string): Promise<Pause[]> {
  // une erreur de lecture est propagee (ne jamais traiter une panne comme "aucune pause")
  const snap = await getAdminFirestore()
    .collection(`users/${userId}/pauses`)
    .orderBy("from", "asc")
    .get();
  return snap.docs.map((doc) => {
    const data = doc.data();
    return {
      id: doc.id,
      from: data.from,
      to: data.to ?? null,
      reason: data.reason ?? "",
    };
  });
}
