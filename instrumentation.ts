// instrumentation.ts for Next.js 16

export function register(): void {
    if (process.env.NEXT_RUNTIME === "nodejs") {
        const timezone = process.env.APP_TIMEZONE || "Europe/Paris";
        process.env.TZ = timezone;
    }
}

// Vercel tourne en UTC ; sans ce réglage "aujourd'hui" reste la veille entre minuit et 1 h ou 2 h (heure de Paris), et les heures de repas sont décalées.
