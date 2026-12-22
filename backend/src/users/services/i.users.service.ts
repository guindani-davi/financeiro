import type {
  Appearance,
  CardCompetenceSetting,
  PlainPassword,
  SafeUser,
} from '@financeiro/shared';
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

  /** Aparência do usuário ativo. Lança `EntityNotFoundException`. */
  public abstract getAppearance(id: User['id']): Promise<Appearance>;

  /** Salva a aparência; os temas precisam existir no DaisyUI. Lança `ValidationFailedException`. */
  public abstract saveAppearance(id: User['id'], appearance: Appearance): Promise<Appearance>;

  /** Em que mês as compras dos cartões da pessoa contam (UC-18). */
  public abstract getCardCompetence(id: User['id']): Promise<CardCompetenceSetting>;

  /** Troca a escolha e recalcula a competência dos lançamentos dos cartões da pessoa. */
  public abstract saveCardCompetence(
    id: User['id'],
    setting: CardCompetenceSetting,
  ): Promise<CardCompetenceSetting>;
}
