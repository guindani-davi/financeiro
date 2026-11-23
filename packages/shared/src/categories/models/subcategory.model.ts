/** Segundo nível da árvore: é o que classifica os itens das transações. */
export class Subcategory {
  public constructor(
    public readonly id: string,
    public readonly categoryId: string,
    public readonly name: string,
    /** Mesada: o outro usuário só vê o total do mês. */
    public readonly isPrivate: boolean,
    /** Entra no orçamento do modo Emergência. */
    public readonly isEssential: boolean,
    public readonly sortOrder: number,
    /** ISO 8601; `null` = não arquivada (veja também a categoria). */
    public readonly archivedAt: string | null,
    /** ISO 8601. Enviado de volta nas edições (optimistic locking). */
    public readonly updatedAt: string,
  ) {}
}
