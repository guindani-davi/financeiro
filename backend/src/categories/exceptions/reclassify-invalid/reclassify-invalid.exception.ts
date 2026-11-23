import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Reclassificação entre subcategorias incompatíveis. */
export class ReclassifyInvalidException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.RECLASSIFY_INVALID);
  }
}
