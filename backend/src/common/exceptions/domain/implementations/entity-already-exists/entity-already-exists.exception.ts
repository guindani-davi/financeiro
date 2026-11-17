import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../domain.exception.js';

export class EntityAlreadyExistsException extends DomainException {
  /** @param entity com artigo indefinido, em pt-BR: 'uma conta', 'um usuário'. */
  public constructor(entity: string) {
    super(DomainExceptionCode.ENTITY_ALREADY_EXISTS, { entity });
  }
}
