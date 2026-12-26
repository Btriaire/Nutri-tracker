type Section = { icon: string; title: string; body: string };

// Decoupe une analyse en sections
export function parseAnalysis(text: string): Section[] {
  if (!text.trim()) return [];

  const sections: Section[] = [];
  let current: { icon: string; title: string; bodyLines: string[] } | null = null;
  let before: string[] = [];

  // Debut de ligne : numero optionnel, prefixe non alphanumerique, puis **Titre**
  const titleRegex = /^(?:\d+\.\s*)?[^\p{L}\p{N}*]*\*\*([^*]+)\*\*(.*)$/u;

  const closeCurrent = (): void => {
    if (!current) return;
    sections.push({
      icon: current.icon,
      title: current.title,
      body: current.bodyLines.join("\n").trim(),
    });
    current = null;
  };

  const flushBefore = (): void => {
    const pre = before.join("\n").trim();
    if (pre) sections.push({ icon: "", title: "", body: pre });
    before = [];
  };

  for (const line of text.split(/\r?\n/)) {
    const match = titleRegex.exec(line);
    if (match) {
      const title = match[1].trim();
      const rest = match[2].replace(/^\s*[-:—–]\s*/, "").trim();

      closeCurrent();
      flushBefore();

      current = {
        icon: iconFor(title),
        title,
        bodyLines: rest ? [rest] : [],
      };
    } else if (current) {
      current.bodyLines.push(line);
    } else {
      before.push(line);
    }
  }

  closeCurrent();
  flushBefore();

  return sections;
}

// Choisit l'icone selon le titre, dans l'ordre des regles
function iconFor(title: string): string {
  const t = title.toLowerCase();
  if (/nutrition|aliment/.test(t)) return "tools-kitchen-2";
  if (/poids|composition/.test(t)) return "scale";
  if (/activit|performance|sport/.test(t)) return "run";
  if (/r[ée]cup|sommeil/.test(t)) return "moon";
  if (/plan|action|objectif/.test(t)) return "target";
  return "notes";
}
