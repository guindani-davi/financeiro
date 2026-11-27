export const PERSON_NAME_MAX_LENGTH = 80;
export const PERSON_NOTES_MAX_LENGTH = 500;
export const PERSON_PIX_KEY_MAX_LENGTH = 100;

/** Terceiro com quem o casal divide gastos (UC-40). Do casal (G21). */
export interface Person {
  id: string;
  name: string;
  /** CPF ou CNPJ, só dígitos; serve às sugestões de reembolso. */
  document: string | null;
  pixKey: string | null;
  notes: string | null;
  archived: boolean;
  updatedAt: string;
}
