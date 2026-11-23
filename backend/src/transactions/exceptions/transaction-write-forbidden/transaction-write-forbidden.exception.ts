import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Quem pede não pode alterar transações desta conta (G1). */
export class TransactionWriteForbiddenException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.TRANSACTION_WRITE_FORBIDDEN);
  }
}
