/** Gera os IDs das entidades (UUID v7, ordenável por tempo). */
export abstract class IIdGenerator {
  public abstract generate(): string;
}
