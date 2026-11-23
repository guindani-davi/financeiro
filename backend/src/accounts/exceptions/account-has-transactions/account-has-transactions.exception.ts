import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Trocar dono ou tipo de conta que já tem lançamentos. */
export class AccountHasTransactionsException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.ACCOUNT_HAS_TRANSACTIONS);
  }
}
