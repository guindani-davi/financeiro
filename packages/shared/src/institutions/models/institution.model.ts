/** Banco ou emissor (Nubank, Itaú, Caju...). */
export class Institution {
  public constructor(
    public readonly id: string,
    public readonly name: string,
    /** ISO 8601; `null` = ativa. */
    public readonly archivedAt: string | null,
    /** ISO 8601. Enviado de volta nas edições (optimistic locking). */
    public readonly updatedAt: string,
  ) {}

  public isActive(): boolean {
    return this.archivedAt === null;
  }
}
