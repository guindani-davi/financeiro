export interface CreatePersonBody {
  name: string;
  pixKey: string | null;
  notes: string | null;
}

export interface UpdatePersonBody extends CreatePersonBody {
  archived?: boolean;
  updatedAt: string;
}
