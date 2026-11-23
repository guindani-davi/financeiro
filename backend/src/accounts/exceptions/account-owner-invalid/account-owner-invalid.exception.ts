import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** O dono informado não é um usuário ativo. */
export class AccountOwnerInvalidException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.ACCOUNT_OWNER_INVALID);
  }
}
