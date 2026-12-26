import { addDays, isPaused } from "./pause";

/** Serie en cours avec UN jour de repos protege par fenetre de 7 jours.
 *  `logged[i]` = une saisie existe il y a i jours (0 = aujourd'hui). Aujourd'hui vide ne compte
 *  pas (journee non finie) ; un jour vide isole ne casse pas la serie mais ne l'allonge pas.
 *  Un jour en pause non saisi est ignore : il ne casse rien et n'utilise pas de repos. */
export function computeCurrentStreak(
  logged: boolean[],
  paused: boolean[] = []
): { currentStreak: number; restDaysUsed: number } {
  let currentStreak = 0;
  let restDaysUsed = 0;
  let lastRestIdx = -99;
  let pendingRest = false;

  const todayEmpty = !logged[0];
  // Premier jour non en pause apres un aujourd'hui vide doit etre saisi.
  let firstAfterEmptyToday = todayEmpty;

  for (let i = 0; i < logged.length; i++) {
    // Aujourd'hui vide : ignore.
    if (i === 0 && todayEmpty) continue;

    // Jour en pause sans saisie : ignore entierement.
    if (paused[i] && !logged[i]) continue;

    // Le premier jour non en pause apres un aujourd'hui vide doit etre saisi.
    if (firstAfterEmptyToday) {
      if (!logged[i]) break;
      firstAfterEmptyToday = false;
    }

    if (logged[i]) {
      currentStreak++;
      if (pendingRest) {
        restDaysUsed++;
        pendingRest = false;
      }
    } else if (i - lastRestIdx >= 7 && !(i === 1 && todayEmpty)) {
      // Jour de repos protege.
      lastRestIdx = i;
      pendingRest = true;
    } else {
      break;
    }
  }

  return { currentStreak, restDaysUsed };
}

/** Plus longue serie de dates reliees par des jours en pause. */
export function computeLongestStreak(
  datesAsc: string[],
  pauses: { from: string; to: string | null }[]
): number {
  if (datesAsc.length === 0) return 0;

  let longest = 1;
  let run = 1;
  let prev = datesAsc[0];

  for (let i = 1; i < datesAsc.length; i++) {
    const date = datesAsc[i];

    // Doublon : n'allonge pas la serie.
    if (date === prev) continue;

    // Verifie les jours strictement entre les deux dates.
    let linked = true;
    let day = addDays(prev, 1);
    while (day < date) {
      if (!isPaused(pauses, day)) {
        linked = false;
        break;
      }
      day = addDays(day, 1);
    }

    if (linked) {
      run++;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }

    prev = date;
  }

  return longest;
}
