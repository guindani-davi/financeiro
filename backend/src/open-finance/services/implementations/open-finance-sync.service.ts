import {
  type Account,
  type BackfillAccountResult,
  type BalanceDivergence,
  ConnectionStatus,
  DomainExceptionCode,
  ReviewStatus,
  TransactionType,
  type SyncRunSummary,
  SyncStatus,
} from '@financeiro/shared';
import { Injectable, Logger } from '@nestjs/common';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IClock } from '../../../clock/i.clock.js';
import { DomainException } from '../../../common/exceptions/domain/domain.exception.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { ERROR_MESSAGES } from '../../../common/i18n/error-messages.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { IPluggyClient, type PluggyAccount } from '../../../pluggy/i.pluggy.client.js';
import { type EngineRule, firstOutcome } from '../../../rules/engine/rules.engine.js';
import { IRulesService } from '../../../rules/services/i.rules.service.js';
import {
  addDays,
  balanceInAppSign,
  connectionStatusOf,
  dateInSaoPaulo,
  type CardBillRow,
  type ImportedTransactionRow,
  toCardBillRow,
  toImportedTransaction,
} from '../../mappers/pluggy.mapper.js';
import {
  type ConnectionRecord,
  IOpenFinanceRepository,
  type UpsertCounts,
} from '../../repositories/i.open-finance.repository.js';
import { IOpenFinanceSyncService, type SyncAllResult } from '../i.open-finance-sync.service.js';
import { PluggyApiKeys } from '../pluggy-api-keys.js';

/** Pendentes mudam por alguns dias: cada sincronização relê esse trecho para trás. */
const OVERLAP_DAYS = 10;

/** Até onde dá para recuar a importação (o Pluggy guarda cerca de um ano de extrato). */
const BACKFILL_MAX_DAYS = 365;

/** `AAAA-MM-DD` → `DD/MM/AAAA`. */
function brDate(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

const STATUS_MESSAGES: Readonly<Partial<Record<ConnectionStatus, string>>> = {
  [ConnectionStatus.EXPIRED]:
    'O consentimento venceu. Renove no Meu Pluggy e troque o itemId da conexão.',
  [ConnectionStatus.ERROR]:
    'O Pluggy não conseguiu atualizar este banco. Confira a conexão no Meu Pluggy.',
};

/** Erro que interrompe a sincronização de uma conexão, já com a mensagem para a tela. */
class SyncStopped extends Error {
  public constructor(
    message: string,
    public readonly status?: ConnectionStatus,
  ) {
    super(message);
  }
}

@Injectable()
export class OpenFinanceSyncService extends IOpenFinanceSyncService {
  private readonly logger = new Logger('OpenFinanceSync');
  private readonly repository: IOpenFinanceRepository;
  private readonly pluggy: IPluggyClient;
  private readonly apiKeys: PluggyApiKeys;
  private readonly accountsService: IAccountsService;
  private readonly rulesService: IRulesService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;

  public constructor(
    repository: IOpenFinanceRepository,
    pluggy: IPluggyClient,
    apiKeys: PluggyApiKeys,
    accountsService: IAccountsService,
    rulesService: IRulesService,
    idGenerator: IIdGenerator,
    clock: IClock,
  ) {
    super();
    this.repository = repository;
    this.pluggy = pluggy;
    this.apiKeys = apiKeys;
    this.accountsService = accountsService;
    this.rulesService = rulesService;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public async syncOwn(connectionId: string, context: RequestContext): Promise<SyncRunSummary> {
    const record = await this.repository.findConnection(connectionId);
    if (!record || record.archivedAt !== null || record.userId !== context.userId) {
      throw new EntityNotFoundException('a conexão');
    }
    return this.syncConnection(record);
  }

  public async syncAll(): Promise<SyncAllResult> {
    const connections = await this.repository.listAllActiveConnections();
    let succeeded = 0;
    for (const record of connections) {
      const run = await this.syncConnection(record);
      if (run.status === SyncStatus.SUCCESS) succeeded += 1;
    }
    return { connections: connections.length, succeeded, failed: connections.length - succeeded };
  }

  public async backfill(
    accountId: string,
    fromDate: string,
    context: RequestContext,
  ): Promise<BackfillAccountResult> {
    const account = await this.accountsService.getById(accountId);
    const record = account.connectionId
      ? await this.repository.findConnection(account.connectionId)
      : null;
    if (!record || record.archivedAt !== null || record.userId !== context.userId) {
      throw new EntityNotFoundException('a conta');
    }
    const now = this.clock.now();
    const today = dateInSaoPaulo(now);
    const newOpeningDate = addDays(fromDate, -1);
    if (newOpeningDate >= account.openingBalanceDate) {
      throw new ValidationFailedException([
        `fromDate: a importação já começa em ${brDate(addDays(account.openingBalanceDate, 1))}; escolha uma data anterior`,
      ]);
    }
    if (fromDate < addDays(today, -BACKFILL_MAX_DAYS)) {
      throw new ValidationFailedException(['fromDate: o banco guarda cerca de um ano de extrato']);
    }

    const { connection, userId } = record;
    const apiKey = await this.apiKeys.forUser(userId);
    const item = await this.pluggy.getItem(apiKey, connection.externalItemId);
    if (connectionStatusOf(item, now) !== ConnectionStatus.ACTIVE) {
      throw new ValidationFailedException([
        'connection: a conexão não está ativa; renove no Meu Pluggy antes',
      ]);
    }
    const link = (await this.accountsService.listProviderLinks(connection.id)).find(
      (candidate) => candidate.accountId === account.id,
    );
    const provider = link
      ? (await this.pluggy.listAccounts(apiKey, connection.externalItemId)).find(
          (candidate) => candidate.id === link.externalId,
        )
      : undefined;
    if (!provider) throw new EntityNotFoundException('a conta no banco');

    const rules = await this.rulesService.engineRules();
    const counts = await this.importAccount(
      account,
      provider,
      record,
      today,
      apiKey,
      rules,
      fromDate,
    );
    const openingBalanceCents = await this.repository.moveOpeningBalance(
      account.id,
      account.openingBalanceDate,
      newOpeningDate,
      { at: this.clock.nowIso(), by: context.userId },
    );
    if (openingBalanceCents === null) throw new ConcurrentModificationException();
    return {
      inserted: counts.inserted,
      updated: counts.updated,
      openingBalanceDate: newOpeningDate,
      openingBalanceCents,
    };
  }

  private async syncConnection(record: ConnectionRecord): Promise<SyncRunSummary> {
    const runId = this.idGenerator.generate();
    await this.repository.startSyncRun(runId, record.connection.id);
    const totals = { inserted: 0, updated: 0, canceled: 0 };
    const divergences: BalanceDivergence[] = [];
    try {
      await this.importConnection(record, totals, divergences);
      return await this.repository.finishSyncRun(runId, {
        ...totals,
        status: SyncStatus.SUCCESS,
        divergences,
        error: null,
      });
    } catch (error) {
      const stopped = this.toStopped(error);
      await this.repository.recordSyncState(
        record.connection.id,
        { lastError: stopped.message, ...(stopped.status && { status: stopped.status }) },
        record.userId,
      );
      return this.repository.finishSyncRun(runId, {
        ...totals,
        status: SyncStatus.ERROR,
        divergences,
        error: stopped.message,
      });
    }
  }

  private async importConnection(
    record: ConnectionRecord,
    totals: { inserted: number; updated: number; canceled: number },
    divergences: BalanceDivergence[],
  ): Promise<void> {
    const { connection, userId } = record;
    const now = this.clock.now();
    const apiKey = await this.apiKeys.forUser(userId);

    const item = await this.pluggy.getItem(apiKey, connection.externalItemId);
    const status = connectionStatusOf(item, now);
    if (status !== ConnectionStatus.ACTIVE) {
      await this.repository.recordSyncState(
        connection.id,
        { consentExpiresAt: item.consentExpiresAt },
        userId,
      );
      throw new SyncStopped(STATUS_MESSAGES[status] ?? 'Conexão indisponível.', status);
    }

    const providerAccounts = await this.pluggy.listAccounts(apiKey, connection.externalItemId);
    const rules = await this.rulesService.engineRules();
    const today = dateInSaoPaulo(now);
    for (const link of await this.accountsService.listProviderLinks(connection.id)) {
      const provider = providerAccounts.find((candidate) => candidate.id === link.externalId);
      if (!provider) continue; // a conta sumiu do banco: nada a importar, nada a apagar (G12)
      const before = await this.accountsService.getById(link.accountId);
      const counts = await this.importAccount(before, provider, record, today, apiKey, rules);
      totals.inserted += counts.inserted;
      totals.updated += counts.updated;
      totals.canceled += counts.canceled;

      const account = await this.accountsService.getById(link.accountId);
      const bankBalanceCents = balanceInAppSign(provider);
      if (account.balanceCents !== bankBalanceCents) {
        divergences.push({
          accountId: account.id,
          appBalanceCents: account.balanceCents,
          bankBalanceCents,
        });
      }
    }

    await this.repository.recordSyncState(
      connection.id,
      {
        status: ConnectionStatus.ACTIVE,
        consentExpiresAt: item.consentExpiresAt,
        lastError: null,
        lastSyncedAt: now,
      },
      userId,
    );
  }

  /**
   * Janela: na primeira vez, do dia seguinte ao saldo inicial (o saldo inicial já inclui o
   * próprio dia, G10); depois, a última sincronização menos {@link OVERLAP_DAYS}, recuando até
   * a pendente mais antiga, que só sai da janela quando o banco a lança ou a cancela (G12).
   */
  private async importAccount(
    account: Account,
    provider: PluggyAccount,
    record: ConnectionRecord,
    today: string,
    apiKey: string,
    rules: readonly EngineRule[],
    /** Recuo da importação: a janela começa aqui, antes do saldo inicial atual. */
    forcedStart?: string,
  ): Promise<UpsertCounts> {
    const firstDay = forcedStart ?? addDays(account.openingBalanceDate, 1);
    const lastSynced = record.connection.lastSyncedAt;
    const state = await this.repository.importState(account.id);
    let windowStart = firstDay;
    if (!forcedStart && lastSynced && state.hasImported) {
      const overlap = addDays(dateInSaoPaulo(new Date(lastSynced)), -OVERLAP_DAYS);
      const start = state.oldestPendingDate ? minDate(overlap, state.oldestPendingDate) : overlap;
      windowStart = maxDate(firstDay, start);
    }
    // Cartão: as faturas antes, para cada compra achar a sua (billId).
    if (provider.type === 'CREDIT') {
      const bills = await this.pluggy.listBills(apiKey, provider.id);
      await this.repository.upsertCardBills(
        account.id,
        bills
          .map((bill) => toCardBillRow(bill, this.idGenerator.generate()))
          .filter((row): row is CardBillRow => row !== null),
        { at: this.clock.nowIso(), by: record.userId },
      );
    }

    if (windowStart > today) {
      return { inserted: 0, updated: 0, canceled: 0 };
    }

    const transactions = await this.pluggy.listTransactions(
      apiKey,
      provider.id,
      windowStart,
      today,
    );
    const rows = transactions
      .map((transaction) =>
        toImportedTransaction(transaction, provider, this.idGenerator.generate()),
      )
      .filter(
        (row): row is ImportedTransactionRow => row !== null && row.transaction_date >= windowStart,
      )
      .map((row) => this.withRules(row, account, rules));
    const withInstallments = await Promise.all(
      rows.map((row) => this.withInstallment(row, account.id)),
    );
    return this.repository.upsertTransactions(account.id, withInstallments, windowStart, {
      at: this.clock.nowIso(),
      by: record.userId,
    });
  }

  /**
   * Parcela nova de uma compra já classificada (decisão de 2026-11-27): sem regra que case, entra
   * com os itens e as partes da última parcela revisada da mesma compra, e já revisada.
   */
  private async withInstallment(
    row: ImportedTransactionRow,
    accountId: string,
  ): Promise<ImportedTransactionRow> {
    if (
      row.items.length > 0 ||
      row.installment_count === null ||
      row.purchase_date === null ||
      row.amount_cents >= 0
    ) {
      return row;
    }
    const template = await this.repository.installmentTemplate(
      accountId,
      row.purchase_date,
      row.installment_count,
      row.amount_cents,
    );
    if (!template) return row;
    return {
      ...row,
      type: TransactionType.EXPENSE,
      review_status: ReviewStatus.REVIEWED,
      items: template.map((item) => ({
        id: this.idGenerator.generate(),
        subcategory_id: item.subcategoryId,
        amount_cents: item.amountCents,
        shares: item.shares.map((share) => ({
          id: this.idGenerator.generate(),
          person_id: share.personId,
          expected_amount_cents: share.expectedAmountCents,
        })),
      })),
    };
  }

  /** UC-22: a primeira regra que casa define tipo, subcategoria e se já sai revisada. */
  private withRules(
    row: ImportedTransactionRow,
    account: Account,
    rules: readonly EngineRule[],
  ): ImportedTransactionRow {
    const outcome = firstOutcome(rules, {
      accountId: account.id,
      accountOwnerId: account.ownerId,
      amountCents: row.amount_cents,
      description: row.description,
      providerCategory: row.provider_category,
      counterpartyDocument: row.counterparty?.document ?? null,
      type: row.type,
    });
    if (!outcome) return row;
    return {
      ...row,
      type: outcome.type,
      review_status: outcome.reviewed ? ReviewStatus.REVIEWED : ReviewStatus.PENDING,
      commitment_id: outcome.commitmentId,
      items: outcome.subcategoryId
        ? [
            {
              id: this.idGenerator.generate(),
              subcategory_id: outcome.subcategoryId,
              amount_cents: Math.abs(row.amount_cents),
            },
          ]
        : [],
    };
  }

  private toStopped(error: unknown): SyncStopped {
    if (error instanceof SyncStopped) return error;
    if (error instanceof DomainException) {
      const message = ERROR_MESSAGES[error.code](error.messageArgs);
      const credentialsProblem =
        error.code === DomainExceptionCode.PLUGGY_CREDENTIALS_INVALID ||
        error.code === DomainExceptionCode.PLUGGY_CREDENTIALS_MISSING;
      return new SyncStopped(message, credentialsProblem ? ConnectionStatus.ERROR : undefined);
    }
    this.logger.error(`Falha inesperada na sincronização: ${String(error)}`);
    return new SyncStopped('Erro inesperado na sincronização. Tente de novo mais tarde.');
  }
}

function maxDate(a: string, b: string): string {
  return a > b ? a : b;
}

function minDate(a: string, b: string): string {
  return a < b ? a : b;
}
