/** Dados de um usuário que podem sair da API (sem senha ou campos internos). */
export class SafeUser {
  public constructor(
    public readonly id: string,
    public readonly name: string,
    public readonly email: string,
  ) {}
}
