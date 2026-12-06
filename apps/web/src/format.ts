/** Dates affichées en JJ/MM/AAAA (design system, Rédaction). */

/** Une date calendaire « AAAA-MM-JJ », sans passer par l'horloge ni le fuseau. */
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day ?? ''}/${month ?? ''}/${year ?? ''}`;
}

/**
 * Une date en JJ/MM/AA : « 12/12/26 ». Exception voulue à JJ/MM/AAAA (design system, Rédaction),
 * pour la seule date de retour d'un équipement emprunté, sur la ligne de l'inventaire (demande du
 * club du 06/12) : la ligne tient sur un téléphone avec le nom de l'emprunteur.
 */
export function formatShortDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  return `${day ?? ''}/${month ?? ''}/${(year ?? '').slice(-2)}`;
}

/** Un instant ISO 8601, ramené au jour dans le fuseau du téléphone. */
export function formatDateTime(isoDateTime: string): string {
  const d = new Date(isoDateTime);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${String(d.getFullYear())}`;
}

/** Un instant ISO 8601, en heure du téléphone : « 14:35 ». */
export function formatTime(isoDateTime: string): string {
  const d = new Date(isoDateTime);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** Un montant en centimes, en euros : « 30,00 € ». */
export function formatCents(cents: number): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

/** L'exercice désigné par son année de début : « 2026-2027 » (RM-18). */
export function formatFiscalYear(year: number): string {
  return `${String(year)}-${String(year + 1)}`;
}

/** « 1 équipement », « 2 équipements ». */
export function countEquipment(n: number): string {
  return `${String(n)} équipement${n > 1 ? 's' : ''}`;
}

/** « aujourd'hui », « dans 1 jour », « dans 12 jours ». */
export function formatDaysLeft(days: number): string {
  if (days <= 0) return "aujourd'hui";
  return days === 1 ? 'dans 1 jour' : `dans ${String(days)} jours`;
}

/** Un lieu : « Louis Blanc · Placard sortie », ou le site seul (composant Lieu). */
export function placeLabel(place: {
  readonly siteName: string;
  readonly locationName?: string | undefined;
}): string {
  return place.locationName ? `${place.siteName} · ${place.locationName}` : place.siteName;
}

/** Une phrase finie : un point final, sauf si elle se termine déjà par une ponctuation. */
export function sentence(text: string): string {
  const t = text.trim();
  return /[.!?…»]$/.test(t) ? t : `${t}.`;
}
