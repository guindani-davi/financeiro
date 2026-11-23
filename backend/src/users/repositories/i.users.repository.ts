import type { NewUserData } from '../mappers/user.mapper.js';
import type { User } from '../models/user.model.js';

export abstract class IUsersRepository {
  public abstract getById(id: User['id']): Promise<User | null>;

  /** Usuários ativos, por nome. */
  public abstract listActive(): Promise<User[]>;

  public abstract getActiveByEmail(email: User['email']): Promise<User | null>;

  /** `actorId` nulo só no cadastro inicial por script. */
  public abstract create(data: NewUserData, actorId: string | null): Promise<User>;
}
