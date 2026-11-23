import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Itens num tipo que não tem itens (transferência, ajuste). */
export class TransactionItemsNotAllowedException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.TRANSACTION_ITEMS_NOT_ALLOWED);
  }
}
