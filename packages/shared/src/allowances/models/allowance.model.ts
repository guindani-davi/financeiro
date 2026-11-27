export enum AllowanceKind {
  BASIC = 'basic',
  /** Sai no modo Emergência. */
  EXTRA = 'extra',
}

/** Versão do valor da mesada de uma pessoa (G16). */
export interface AllowanceVersion {
  userId: string;
  kind: AllowanceKind;
  /** `AAAA-MM-01`. */
  validFrom: string;
  amountCents: number;
}

/** Um mês do histórico da mesada de uma pessoa (só totais). */
export interface AllowanceMonth {
  /** `AAAA-MM-01`. */
  referenceMonth: string;
  /** Básica + extra (só a básica no modo Emergência). */
  allowanceCents: number;
  spentCents: number;
  /** Mesada − gasto, ou zero se estourou (o estouro não desconta do acumulado). */
  surplusCents: number;
  accumulatedCents: number;
}

/** Gasto do mês numa subcategoria privada: só para a própria pessoa (P2). */
export interface AllowanceSpending {
  subcategoryId: string;
  name: string;
  spentCents: number;
}

/** A mesada de uma pessoa no mês (UC-36). */
export interface PersonAllowance {
  userId: string;
  name: string;
  /** É quem está vendo: só então vem o gasto por subcategoria. */
  isViewer: boolean;
  /** Valores vigentes no mês (a extra vale 0 no modo Emergência em `allowanceCents`). */
  basicCents: number;
  extraCents: number;
  allowanceCents: number;
  spentCents: number;
  /** Mesada − gasto (negativo = estourou). */
  remainingCents: number;
  accumulatedCents: number;
  /** Vazio para quem não é a pessoa. */
  bySubcategory: AllowanceSpending[];
  /** Do mês mais recente para o mais antigo, desde o primeiro com mesada. */
  history: AllowanceMonth[];
}

export interface AllowanceSummary {
  /** `AAAA-MM-01`. */
  referenceMonth: string;
  isEmergency: boolean;
  /** Quem vê primeiro. */
  people: PersonAllowance[];
}
