import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Conta nova (ou trocada de instituição) apontando para uma instituição arquivada. */
export class InstitutionArchivedException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.INSTITUTION_ARCHIVED);
  }
}
