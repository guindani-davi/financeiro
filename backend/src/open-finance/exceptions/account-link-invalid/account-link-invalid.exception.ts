import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Vínculo de conta impossível (dono, tipo, conta arquivada ou já vinculada). */
export class AccountLinkInvalidException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.ACCOUNT_LINK_INVALID);
  }
}
