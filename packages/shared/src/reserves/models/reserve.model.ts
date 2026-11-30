/** Como uma conta de investimento entra numa reserva (UC-54). */
export enum ReserveShareKind {
  /** A conta inteira. */
  FULL = 'full',
  /** Um valor fixo (no máximo o saldo da conta). */
  AMOUNT = 'amount',
  /** Um percentual do saldo. */
  PERCENT = 'percent',
}

/** 100% em `shareValue` de um vínculo por percentual (centésimos de ponto percentual). */
export const RESERVE_PERCENT_SCALE = 10_000;

export interface Reserve {
  id: string;
  name: string;
  description: string | null;
  /** Opcional: sem alvo, sem % e sem projeção. */
  targetCents: number | null;
  /** `AAAA-MM-DD`, opcional. */
  targetDate: string | null;
  /** 0 = mais importante. */
  priority: number;
  archived: boolean;
  updatedAt: string;
}

/** Vínculo de uma conta de investimento com a reserva, com vigência (G31). */
export interface ReserveLink {
  id: string;
  reserveId: string;
  accountId: string;
  shareKind: ReserveShareKind;
  /** Centavos (`amount`), centésimos de ponto percentual (`percent`) ou nulo (`full`). */
  shareValue: number | null;
  /** `AAAA-MM-DD`: vale a partir deste dia. */
  validFrom: string;
  /** `AAAA-MM-DD`: deixa de valer neste dia; nulo = vigente. */
  validTo: string | null;
}

/** Saldo da reserva no fim de um mês. */
export interface ReserveMonth {
  /** `AAAA-MM-01`. */
  referenceMonth: string;
  balanceCents: number;
}

/** Uma reserva com saldo, progresso, vínculos, evolução e projeção (UC-53). */
export interface ReserveSummary {
  reserve: Reserve;
  /** Hoje (G31). */
  balanceCents: number;
  /** Saldo ÷ alvo, em % inteiro; nulo sem alvo. */
  percentOfTarget: number | null;
  /** Vigentes e encerrados, do mais recente ao mais antigo. */
  links: ReserveLink[];
  /** Últimos 12 meses, do mais antigo ao mais recente. */
  months: ReserveMonth[];
  /**
   * Meses para chegar ao alvo no ritmo dos últimos 6 meses. Nulo: sem alvo, alvo já atingido
   * ou sem crescimento no período.
   */
  monthsToTarget: number | null;
}

/** Reserva no Início: saldo e % do alvo. */
export interface ReserveProgress {
  reserveId: string;
  name: string;
  balanceCents: number;
  targetCents: number | null;
  percentOfTarget: number | null;
}
