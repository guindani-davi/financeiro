import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** Conta de outro dono vinculada a uma conexão (regra do banco). */
export class AccountLinkOwnerMismatchException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.ACCOUNT_LINK_OWNER_MISMATCH);
  }
}
