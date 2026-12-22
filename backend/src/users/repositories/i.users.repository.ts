import type { Appearance, CardCompetence } from '@financeiro/shared';
import type { NewUserData } from '../mappers/user.mapper.js';
import type { User } from '../models/user.model.js';

export abstract class IUsersRepository {
  public abstract getById(id: User['id']): Promise<User | null>;

  /** Usuários ativos, por nome. */
  public abstract listActive(): Promise<User[]>;

  public abstract getActiveByEmail(email: User['email']): Promise<User | null>;

  /** `actorId` nulo só no cadastro inicial por script. */
  public abstract create(data: NewUserData, actorId: string | null): Promise<User>;

  /** Grava a aparência do próprio usuário. */
  public abstract updateAppearance(id: User['id'], appearance: Appearance): Promise<User>;

  /** Troca a escolha e recalcula a competência dos cartões da pessoa (numa transação só). */
  public abstract updateCardCompetence(id: User['id'], mode: CardCompetence): Promise<User>;
}
