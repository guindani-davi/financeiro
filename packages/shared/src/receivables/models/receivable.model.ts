import type { Person } from '../../people/models/person.model.js';
import type { OpenShare } from '../../refunds/models/refund.model.js';

/** O que uma pessoa deve ao casal (UC-44). */
export interface PersonReceivable {
  person: Person;
  /** Soma das partes dela. */
  expectedAmountCents: number;
  receivedAmountCents: number;
  writtenOffAmountCents: number;
  /** Excedente de reembolsos guardado como crédito dela. */
  creditAmountCents: number;
  /** Esperado − recebido − baixado − crédito (negativo = sobra crédito). */
  openAmountCents: number;
}

export interface ReceivablesSummary {
  /** Quem tem algo em aberto ou crédito primeiro, por nome. */
  people: PersonReceivable[];
  /** Soma do que está em aberto (sem os créditos que sobram). */
  totalOpenCents: number;
}

/** Baixa (UC-43, G27): o que falta de uma parte vira despesa do casal. */
export interface RefundWriteOff {
  id: string;
  splitShareId: string;
  amountCents: number;
  subcategoryId: string;
  /** "Saúde › Remédios". */
  subcategoryLabel: string;
  /** `AAAA-MM-01`. */
  referenceMonth: string;
  reason: string | null;
  /** "Remédios · Farmácia (10/03/2031)". */
  shareLabel: string;
  updatedAt: string;
}

/** Valor de um reembolso que foi para a pessoa (para uma parte dela ou como crédito). */
export interface PersonRefundEntry {
  refundId: string;
  transactionDate: string;
  description: string;
  amountCents: number;
  /** "Parte: Remédios · Farmácia (10/03/2031)" ou "Crédito". */
  label: string;
}

export interface PersonReceivableDetail {
  receivable: PersonReceivable;
  openShares: OpenShare[];
  writeOffs: RefundWriteOff[];
  refunds: PersonRefundEntry[];
}
