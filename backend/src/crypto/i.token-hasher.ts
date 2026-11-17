/** Tokens opacos (refresh, redefinição de senha): o valor vai ao cliente; só o hash é gravado. */
export abstract class ITokenHasher {
  /** Valor aleatório com 256 bits de entropia, seguro para URL. */
  public abstract generate(): string;

  /** Hash determinístico, usado para gravar e procurar o token. */
  public abstract hash(token: string): string;
}
