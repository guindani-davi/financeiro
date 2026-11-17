/** Fonte da data/hora atual. Injetável para que os testes controlem o tempo. */
export abstract class IClock {
  public abstract now(): Date;

  public nowIso(): string {
    return this.now().toISOString();
  }
}
