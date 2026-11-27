import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Subcategoria de outro tipo ou privada: o compromisso é do casal (G15). */
export class CommitmentSubcategoryInvalidException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.COMMITMENT_SUBCATEGORY_INVALID);
  }
}
