/** Quem gravou e quando: vira `created_*`/`updated_*` nas tabelas (04, seção 4.3). */
export interface AuditStamp {
  /** ISO 8601, vindo do `IClock`. */
  readonly at: string;
  readonly by: string;
}
