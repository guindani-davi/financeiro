import { type Appearance, CardCompetence, DEFAULT_APPEARANCE, SafeUser } from '@financeiro/shared';

/** Usuário completo, só para uso interno do back-end (tem o hash da senha). */
export class User {
  public constructor(
    public readonly id: string,
    public readonly name: string,
    public readonly email: string,
    public readonly hashedPassword: string,
    public readonly archivedAt: Date | null,
    public readonly appearance: Appearance = DEFAULT_APPEARANCE,
    /** Em que mês as compras dos cartões da pessoa contam (UC-18). */
    public readonly cardCompetence: CardCompetence = CardCompetence.DUE_MONTH,
  ) {}

  public isActive(): boolean {
    return this.archivedAt === null;
  }

  public toSafe(): SafeUser {
    return new SafeUser(this.id, this.name, this.email);
  }
}
