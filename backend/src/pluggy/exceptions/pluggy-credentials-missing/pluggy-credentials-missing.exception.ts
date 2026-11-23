import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';

/** O usuário ainda não cadastrou as credenciais do Pluggy. */
export class PluggyCredentialsMissingException extends DomainException {
  public constructor() {
    super(DomainExceptionCode.PLUGGY_CREDENTIALS_MISSING);
  }
}
