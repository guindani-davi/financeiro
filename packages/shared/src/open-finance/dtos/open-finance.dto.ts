import type { OpenFinanceConnection } from '../models/open-finance.model.js';

export interface SavePluggyCredentialsBody {
  clientId: string;
  /** Só na ida: a API cifra e nunca devolve. */
  clientSecret: string;
}

export interface CreateConnectionBody {
  externalItemId: OpenFinanceConnection['externalItemId'];
  institutionId: OpenFinanceConnection['institutionId'];
}

export interface UpdateConnectionBody {
  /** Troca o item (o id muda ao renovar o consentimento). */
  externalItemId?: OpenFinanceConnection['externalItemId'];
  institutionId?: OpenFinanceConnection['institutionId'];
  /** `true` desconecta (arquiva); as contas vinculadas voltam a ser manuais. */
  archived?: boolean;
  updatedAt: OpenFinanceConnection['updatedAt'];
}

/**
 * Vínculo de uma conta do Pluggy. Com `accountId`, liga a uma conta do app; com
 * `createNickname`, cria uma conta nova; sem nenhum dos dois, não importa (desvincula).
 */
export interface ProviderAccountLink {
  externalId: string;
  accountId?: string;
  createNickname?: string;
}

export interface SaveConnectionLinksBody {
  links: ProviderAccountLink[];
}

/**
 * Recuar o início da importação de uma conta (o saldo inicial vai para o dia anterior a
 * `fromDate`): traz do banco o que ficou antes do saldo inicial, sem mudar o saldo de hoje.
 */
export interface BackfillAccountBody {
  /** `AAAA-MM-DD`: primeiro dia a importar. */
  fromDate: string;
}

export interface BackfillAccountResult {
  inserted: number;
  updated: number;
  /** Nova data do saldo inicial (`fromDate` − 1). */
  openingBalanceDate: string;
  openingBalanceCents: number;
}
