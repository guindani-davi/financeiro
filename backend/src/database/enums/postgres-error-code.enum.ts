/** SQLSTATEs tratados pelos repositórios (ver docs/arquitetura/04-banco-de-dados.md, 8.1). */
export enum PostgresErrorCode {
  UNIQUE_VIOLATION = '23505',
  FOREIGN_KEY_VIOLATION = '23503',
  CHECK_VIOLATION = '23514',
  RAISE_EXCEPTION = 'P0001',
}
