export const WRITE_OFF_REASON_MAX_LENGTH = 200;

/** Dar baixa numa parte em aberto (UC-43). */
export interface CreateWriteOffBody {
  splitShareId: string;
  amountCents: number;
  /** Subcategoria de despesa, fora da mesada (padrão na tela: a do item). */
  subcategoryId: string;
  /** `AAAA-MM-01` (padrão na tela: o mês atual). */
  referenceMonth: string;
  reason: string | null;
}

export interface ApplyCreditResponse {
  /** Quanto do crédito quitou partes em aberto. */
  appliedCents: number;
}
