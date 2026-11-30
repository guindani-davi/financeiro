import { OccurrenceDisplayStatus, OccurrenceStatus } from '@financeiro/shared';

/** Data `AAAA-MM-DD` de um instante no fuso de São Paulo. */
export function dateInSaoPaulo(instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(instant);
}

/** Dia de hoje em São Paulo (`AAAA-MM-DD`). */
export function todayInSaoPaulo(now: Date): string {
  return dateInSaoPaulo(now);
}

/** Primeiro dia do mês de uma data (`AAAA-MM-01`). */
export function monthOf(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** Soma meses a um `AAAA-MM-01`. */
export function addMonths(month: string, count: number): string {
  const year = Number(month.slice(0, 4));
  const index = Number(month.slice(5, 7)) - 1 + count;
  const target = new Date(Date.UTC(year, index, 1));
  return target.toISOString().slice(0, 10);
}

/** Soma dias a um `AAAA-MM-DD`. */
export function addDaysTo(date: string, days: number): string {
  const target = new Date(`${date}T00:00:00Z`);
  target.setUTCDate(target.getUTCDate() + days);
  return target.toISOString().slice(0, 10);
}

/** "Atrasada" não é gravada: é prevista com vencimento antes de hoje (G19). */
export function displayStatusOf(
  status: OccurrenceStatus,
  dueDate: string,
  today: string,
): OccurrenceDisplayStatus {
  if (status === OccurrenceStatus.SETTLED) return OccurrenceDisplayStatus.SETTLED;
  if (status === OccurrenceStatus.SKIPPED) return OccurrenceDisplayStatus.SKIPPED;
  return dueDate < today ? OccurrenceDisplayStatus.OVERDUE : OccurrenceDisplayStatus.EXPECTED;
}
