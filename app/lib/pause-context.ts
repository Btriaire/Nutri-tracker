import { addDays, isIsoDate, isPaused, resumeShare, type Pause, type ResumePlan } from "./pause";

export type PausePhase = "none" | "active" | "resuming" | "recent" | "past";
export interface PauseContext { phase: PausePhase; pausedDays: number; totalDays: number; note: string; prompt: string }
export const RECENT_DAYS = 14;

export function pauseContext(pauses: Pause[], resume: ResumePlan | null | undefined, from: string, to: string): PauseContext {
    if (!isIsoDate(from) || !isIsoDate(to) || from > to) {
        return { phase: "none", pausedDays: 0, totalDays: 0, note: "", prompt: "" };
    }

    let totalDays = 0;
    let pausedDays = 0;


    for (let date = from; date <= to; date = addDays(date, 1)) {
        totalDays++;
        if (isPaused(pauses, date)) {
            pausedDays++;
        }
    }

    let phase: PausePhase = "none";
    let reason = "";
    let note = "";
    let prompt = "";

    if (isPaused(pauses, to)) {
        phase = "active";
        const activePause = pauses.find(p => p.from <= to && (p.to === null || p.to >= to));
        reason = activePause?.reason || "";
        note = "Tu es en pause : ces jours ne comptent pas dans tes moyennes. Profite-en, tu reprendras à ton rythme.";
    } else if (resume && resume.startDate <= to && resumeShare(resume, to) < 1) {
        phase = "resuming";
        const resumeDay = Math.floor((new Date(to).getTime() - new Date(resume.startDate).getTime()) / (1000 * 60 * 60 * 24)) + 1;
        note = `Reprise en douceur, jour ${resumeDay} sur ${resume.days}. Chaque journée notée compte, tes objectifs remontent progressivement.`;
    } else {
        const recentPause = pauses
            .filter(p => p.to !== null && p.to < to && addDays(p.to, RECENT_DAYS) >= to)
            .sort((a, b) => (b.to || "").localeCompare(a.to || ""))[0];
        if (recentPause) {
            phase = "recent";
            reason = recentPause.reason;
            note = "Tu viens de reprendre après une pause : bravo. Laisse-toi quelques jours pour retrouver tes repères.";
        } else if (pausedDays > 0) {
            phase = "past";
            const pastPause = pauses
                .filter(p => p.to !== null && p.to < to)
                .sort((a, b) => (b.to || "").localeCompare(a.to || ""))[0];
            reason = pastPause?.reason || "";
            note = `${pausedDays} jour${pausedDays > 1 ? "s" : ""} de pause sur cette période : ils sont exclus des moyennes, seul ton rythme habituel est analysé.`;
        }
    }

    if (phase !== "none") {
        reason = reason.replace(/[^\p{L}\p{N} '-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
        prompt = `\n\nPAUSE DECLAREE : ${phase === "active" ? "en cours" : phase === "resuming" ? "en reprise" : phase === "recent" ? "recente" : "passee"}`;
        if (pausedDays > 0) {
            prompt += `, ${pausedDays} jour${pausedDays > 1 ? "s" : ""} de pause sur ${totalDays}`;
        }
        if (reason) {
            prompt += `, « ${reason} »`;
        }
        prompt += ". Les moyennes d'apport et d'activité excluent les jours de pause. Ne présente pas les jours manquants ou une activité plus faible pendant la pause comme un échec, une irrégularité ou une carence. Une petite variation de poids après une pause est souvent due à l'eau et au contenu digestif : mets-la en perspective sans le nier, sans promesse. Ne culpabilise jamais, ne propose jamais de compenser par restriction ou excès d'exercice. Relance positive : un point qui va déjà bien d'après les données, puis UN petit pas réalisable (en pause : pas de pression pour reprendre, seulement un geste léger facultatif ; en reprise ou récente : un simple pas pour aujourd'hui ; en pause passée : valorise la reprise). SÉCURITÉ : les symptômes, tension, glycémie, rythme cardiaque et tout signal médical sont analysés normalement, la pause n'explique ni minimise rien.";
    }

    return { phase, pausedDays, totalDays, note, prompt };
}
