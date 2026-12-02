/** Dates affichées en JJ/MM/AAAA (design system, Rédaction). */

/** Une date calendaire « AAAA-MM-JJ », sans passer par l'horloge ni le fuseau. */
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day ?? ''}/${month ?? ''}/${year ?? ''}`;
}

/** Un instant ISO 8601, ramené au jour dans le fuseau du téléphone. */
export function formatDateTime(isoDateTime: string): string {
  const d = new Date(isoDateTime);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${String(d.getFullYear())}`;
}

/** « aujourd'hui », « dans 1 jour », « dans 12 jours ». */
export function formatDaysLeft(days: number): string {
  if (days <= 0) return "aujourd'hui";
  return days === 1 ? 'dans 1 jour' : `dans ${String(days)} jours`;
}
