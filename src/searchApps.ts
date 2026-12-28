/**
 * Apps whose name holds what was typed: names that start with it first, then names with a word that starts with it,
 * then the rest. Within each, the order given.
 */
export function searchApps<T extends { label: string }>(apps: T[], typed: string): T[] {
  const q = typed.trim().toLowerCase();
  if (!q) return [];
  const rank = (label: string) => {
    const l = label.toLowerCase();
    if (l.startsWith(q)) return 0;
    if (l.split(/\s+/).some((w) => w.startsWith(q))) return 1;
    return l.includes(q) ? 2 : 3;
  };
  return apps
    .map((app) => ({ app, rank: rank(app.label) }))
    .filter((a) => a.rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .map((a) => a.app);
}
