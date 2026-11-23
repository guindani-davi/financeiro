import type { Institution } from '../models/institution.model.js';

export const INSTITUTION_NAME_MAX_LENGTH = 60;

export interface CreateInstitutionBody {
  name: Institution['name'];
}

export interface UpdateInstitutionBody {
  name?: Institution['name'];
  /** `true` arquiva; `false` reativa. */
  archived?: boolean;
  /** O `updatedAt` lido; se outra pessoa alterou depois, a API responde 409. */
  updatedAt: Institution['updatedAt'];
}
