import { DomainExceptionCode } from '@financeiro/shared';
import { DomainException } from '../../domain.exception.js';

export class EntityNotFoundException extends DomainException {
  /** @param entity com artigo, em pt-BR: 'a conta', 'o usuário'. */
  public constructor(entity: string) {
    super(DomainExceptionCode.ENTITY_NOT_FOUND, { entity });
  }
}
