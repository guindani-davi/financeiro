import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Lançamento anterior à data do saldo inicial da conta. */
export class TransactionBeforeOpeningBalanceException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.TRANSACTION_BEFORE_OPENING_BALANCE);
  }
}
