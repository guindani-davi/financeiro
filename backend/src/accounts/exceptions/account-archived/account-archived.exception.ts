import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Lançamento novo em conta arquivada. */
export class AccountArchivedException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.ACCOUNT_ARCHIVED);
  }
}
