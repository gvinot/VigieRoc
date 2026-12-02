import { isoDate, type IsoDate } from '@app/domain';

/**
 * La date du jour, dans le fuseau du téléphone ou du navigateur. C'est elle que l'API simulée
 * passe aux règles : packages/domain ne lit jamais l'horloge.
 */
export function localToday(now: Date = new Date()): IsoDate {
  const two = (n: number) => String(n).padStart(2, '0');
  return isoDate(`${String(now.getFullYear())}-${two(now.getMonth() + 1)}-${two(now.getDate())}`);
}
