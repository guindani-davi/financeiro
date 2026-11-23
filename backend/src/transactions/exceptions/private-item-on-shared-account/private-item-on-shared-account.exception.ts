import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Item de mesada em conta do casal. */
export class PrivateItemOnSharedAccountException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.PRIVATE_ITEM_ON_SHARED_ACCOUNT);
  }
}
