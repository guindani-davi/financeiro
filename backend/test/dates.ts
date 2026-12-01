/**
 * Datas dos testes e2e no fuso do servidor (São Paulo). Com UTC, perto da meia-noite o teste e o
 * servidor discordam de "hoje" e do mês.
 */
export function todayInSaoPaulo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

/** Hoje (São Paulo) mais `delta` dias, `AAAA-MM-DD`. */
export function daysFromToday(delta: number): string {
  const date = new Date(`${todayInSaoPaulo()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/** Primeiro dia do mês atual (São Paulo) mais `delta` meses, `AAAA-MM-01`. */
export function monthStartFromToday(delta: number): string {
  const date = new Date(`${todayInSaoPaulo().slice(0, 7)}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 10);
}
