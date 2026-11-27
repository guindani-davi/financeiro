export interface CreatePersonBody {
  name: string;
  /** CPF ou CNPJ; pontuação é ignorada. */
  document: string | null;
  pixKey: string | null;
  notes: string | null;
}

export interface UpdatePersonBody extends CreatePersonBody {
  archived?: boolean;
  updatedAt: string;
}
