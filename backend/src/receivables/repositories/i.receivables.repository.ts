import type { CreateWriteOffBody, PersonRefundEntry, RefundWriteOff } from '@financeiro/shared';
import type { AuditStamp } from '../../common/models/audit-stamp.js';

/** Linha de `get_receivables`. */
export interface ReceivableRow {
  readonly personId: string;
  readonly expectedAmountCents: number;
  readonly receivedAmountCents: number;
  readonly writtenOffAmountCents: number;
  readonly creditAmountCents: number;
}

export abstract class IReceivablesRepository {
  public abstract receivables(): Promise<ReceivableRow[]>;

  /** Baixas ativas nas partes da pessoa, das mais novas para as mais antigas. */
  public abstract writeOffs(personId: string): Promise<RefundWriteOff[]>;

  /** O que reembolsos ativos levaram para a pessoa (partes e crédito), dos mais novos primeiro. */
  public abstract refunds(personId: string): Promise<PersonRefundEntry[]>;

  public abstract createWriteOff(
    id: string,
    body: CreateWriteOffBody,
    audit: AuditStamp,
  ): Promise<void>;

  /** Desfazer = arquivar. `false` = alguém alterou desde `expectedUpdatedAt`. */
  public abstract archiveWriteOff(
    id: string,
    expectedUpdatedAt: string,
    audit: AuditStamp,
  ): Promise<boolean>;
}
