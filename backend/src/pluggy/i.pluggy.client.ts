/** Item do Pluggy (um banco conectado no Meu Pluggy), só com o que o app usa. */
export interface PluggyItem {
  readonly id: string;
  /** `UPDATED`, `UPDATING`, `LOGIN_ERROR`, `OUTDATED`... */
  readonly status: string;
  readonly executionStatus: string | null;
  readonly consentExpiresAt: string | null;
  readonly lastUpdatedAt: string | null;
}

/** Conta do Pluggy, só com o que o app usa. */
export interface PluggyAccount {
  readonly id: string;
  /** `BANK` ou `CREDIT`. */
  readonly type: string;
  /** `CHECKING_ACCOUNT`, `SAVINGS_ACCOUNT`, `CREDIT_CARD`... */
  readonly subtype: string | null;
  readonly name: string;
  readonly number: string | null;
  /** Saldo no sinal do Pluggy (cartão: valor devido positivo). */
  readonly balance: number;
}

/** Uma ponta de um Pix/TED (`paymentData.payer` ou `receiver`). */
export interface PluggyParty {
  readonly name: string | null;
  /** `CPF` ou `CNPJ`. */
  readonly documentType: string | null;
  readonly document: string | null;
}

/** Transação do Pluggy, só com o que o app usa (sinal do Pluggy). */
export interface PluggyTransaction {
  readonly id: string;
  /** ISO 8601. */
  readonly date: string;
  readonly description: string;
  readonly amount: number;
  /** `POSTED` ou `PENDING`. */
  readonly status: string;
  readonly category: string | null;
  readonly categoryId: string | null;
  readonly operationType: string | null;
  readonly payer: PluggyParty | null;
  readonly receiver: PluggyParty | null;
  /** Cartão: data prevista da fatura em que a compra cai (`AAAA-MM-DD`). */
  readonly billForecastDate: string | null;
  /** Cartão: fatura (fechada) em que a compra caiu. */
  readonly billId: string | null;
  /** Cartão parcelado: parcela atual e total de parcelas. */
  readonly installmentNumber: number | null;
  readonly totalInstallments: number | null;
  /** Cartão parcelado: data da compra original (ISO 8601). */
  readonly purchaseDate: string | null;
}

/** Fatura fechada de cartão (`GET /bills`), só com o que o app usa (valores positivos). */
export interface PluggyBill {
  readonly id: string;
  /** ISO 8601. */
  readonly dueDate: string;
  readonly closingDate: string | null;
  readonly totalAmount: number;
  readonly minimumPaymentAmount: number | null;
  /** Soma dos pagamentos informados na fatura. */
  readonly paidAmount: number;
}

/**
 * API do Pluggy (https://api.pluggy.ai). Só o back-end chama; as credenciais são de cada
 * usuário. As falhas viram exceções de domínio (credenciais inválidas, item inexistente,
 * Pluggy fora do ar).
 */
export abstract class IPluggyClient {
  /** Troca Client ID + Secret por uma apiKey (vale 2 horas). */
  public abstract authenticate(clientId: string, clientSecret: string): Promise<string>;

  public abstract getItem(apiKey: string, itemId: string): Promise<PluggyItem>;

  public abstract listAccounts(apiKey: string, itemId: string): Promise<PluggyAccount[]>;

  /** Todas as páginas de `GET /v2/transactions` de uma conta, entre as datas (`AAAA-MM-DD`). */
  public abstract listTransactions(
    apiKey: string,
    accountId: string,
    dateFrom: string,
    dateTo: string,
  ): Promise<PluggyTransaction[]>;

  /** Faturas fechadas de uma conta de cartão. */
  public abstract listBills(apiKey: string, accountId: string): Promise<PluggyBill[]>;
}
