import type { PlainPassword, SafeUser } from '@financeiro/shared';
import type { User } from '../models/user.model.js';

export interface CreateUserInput {
  readonly name: string;
  readonly email: string;
  readonly password: PlainPassword;
}

export abstract class IUsersService {
  /** Usuário ativo, pronto para sair da API. Lança `EntityNotFoundException`. */
  public abstract getSafeById(id: User['id']): Promise<SafeUser>;

  /** Usuários ativos (para escolher o dono de uma conta, por exemplo). */
  public abstract listActiveSafe(): Promise<SafeUser[]>;

  /** Usuário ativo ou `null` (arquivado ou inexistente). Uso interno da autenticação. */
  public abstract findActiveById(id: User['id']): Promise<User | null>;

  public abstract findActiveByEmail(email: User['email']): Promise<User | null>;

  /** `actorId` nulo só no cadastro inicial por script. */
  public abstract create(input: CreateUserInput, actorId: string | null): Promise<SafeUser>;
}
