/**
 * Ciclo do cartão (UC-18, lançamento manual). A fatura de um mês é identificada pelo mês do
 * vencimento (`AAAA-MM-01`), que é também a competência das compras dela.
 *
 * - Fecha no `closingDay` (ou no último dia, nos meses mais curtos).
 * - Vence no `dueDay` seguinte ao fechamento: no mesmo mês, se `dueDay > closingDay`; senão, no
 *   mês seguinte.
 * - A fatura fecha no começo do dia do fechamento: a compra entra na fatura que fecha depois
 *   dela; a feita no próprio dia do fechamento já cai na fatura seguinte (como nos bancos).
 */

function lastDay(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function iso(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Mês seguinte (ou anterior, com `delta` negativo): `[ano, mês]` com mês de 1 a 12. */
function shift(year: number, month: number, delta: number): [number, number] {
  const index = year * 12 + (month - 1) + delta;
  return [Math.floor(index / 12), (index % 12) + 1];
}

/** Dia `day` do mês, limitado ao último dia dele. */
function clampedDate(year: number, month: number, day: number): string {
  return iso(year, month, Math.min(day, lastDay(year, month)));
}

/** Fechamento e vencimento da fatura que vence em `referenceMonth` (`AAAA-MM-01`). */
export function cardBillDates(
  referenceMonth: string,
  closingDay: number,
  dueDay: number,
): { closingDate: string; dueDate: string } {
  const year = Number(referenceMonth.slice(0, 4));
  const month = Number(referenceMonth.slice(5, 7));
  const [closingYear, closingMonth] = dueDay > closingDay ? [year, month] : shift(year, month, -1);
  return {
    closingDate: clampedDate(closingYear, closingMonth, closingDay),
    dueDate: clampedDate(year, month, dueDay),
  };
}

/** Competência (mês do vencimento) de uma compra feita em `date` (`AAAA-MM-DD`). */
export function cardBillMonth(date: string, closingDay: number, dueDay: number): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const closingThisMonth = clampedDate(year, month, closingDay);
  const [closingYear, closingMonth] =
    date < closingThisMonth ? [year, month] : shift(year, month, 1);
  const [dueYear, dueMonth] =
    dueDay > closingDay ? [closingYear, closingMonth] : shift(closingYear, closingMonth, 1);
  return iso(dueYear, dueMonth, 1);
}

/** A data `months` meses depois de `date`, no mesmo dia (ou no último, se o mês for mais curto). */
export function addMonthsToDate(date: string, months: number): string {
  const [year, month] = shift(Number(date.slice(0, 4)), Number(date.slice(5, 7)), months);
  return clampedDate(year, month, Number(date.slice(8, 10)));
}
