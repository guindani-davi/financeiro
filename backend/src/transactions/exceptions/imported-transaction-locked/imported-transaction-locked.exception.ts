import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Transação importada: conta, data e valor vêm do banco e ela não é excluída (G12). */
export class ImportedTransactionLockedException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.IMPORTED_TRANSACTION_LOCKED);
  }
}
