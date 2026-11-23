import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** A soma dos itens difere do valor da transação. */
export class TransactionItemsSumMismatchException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.TRANSACTION_ITEMS_SUM_MISMATCH);
  }
}
