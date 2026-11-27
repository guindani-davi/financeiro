import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** A transação não pode pagar a ocorrência (UC-32): inativa, direção errada, só de mesada ou já ligada. */
export class OccurrenceTransactionInvalidException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.OCCURRENCE_TRANSACTION_INVALID);
  }
}
