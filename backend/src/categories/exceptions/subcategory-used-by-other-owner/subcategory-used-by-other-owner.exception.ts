import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Mudar a marcação de privada de uma subcategoria com lançamentos da outra pessoa (G39). */
export class SubcategoryUsedByOtherOwnerException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.SUBCATEGORY_USED_BY_OTHER_OWNER);
  }
}
