import type {
  CreateConnectionBody,
  OpenFinanceConnection,
  PluggyCredentialsStatus,
  ProviderAccount,
  SaveConnectionLinksBody,
  SavePluggyCredentialsBody,
  UpdateConnectionBody,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IClock } from '../../../clock/i.clock.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ICipher } from '../../../crypto/i.cipher.js';
import { ITokenHasher } from '../../../crypto/i.token-hasher.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { IInstitutionsService } from '../../../institutions/services/i.institutions.service.js';
import { PluggyCredentialsMissingException } from '../../../pluggy/exceptions/pluggy-credentials-missing/pluggy-credentials-missing.exception.js';
import { IPluggyClient, type PluggyAccount } from '../../../pluggy/i.pluggy.client.js';
import { AccountLinkInvalidException } from '../../exceptions/account-link-invalid/account-link-invalid.exception.js';
import {
  balanceInAppSign,
  connectionStatusOf,
  numberSuffix,
  suggestedAccountType,
} from '../../mappers/pluggy.mapper.js';
import {
  type ConnectionChanges,
  type ConnectionRecord,
  IOpenFinanceRepository,
} from '../../repositories/i.open-finance.repository.js';
import { IOpenFinanceService } from '../i.open-finance.service.js';

/** A apiKey do Pluggy vale 2 h; reusamos por menos tempo, com folga. */
const API_KEY_TTL_MS = 90 * 60 * 1000;

/** Data de hoje em São Paulo, `AAAA-MM-DD`. */
function todayInSaoPaulo(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
}

@Injectable()
export class OpenFinanceService extends IOpenFinanceService {
  private readonly apiKeys = new Map<string, { key: string; expiresAt: number }>();
  private readonly repository: IOpenFinanceRepository;
  private readonly pluggy: IPluggyClient;
  private readonly cipher: ICipher;
  private readonly tokens: ITokenHasher;
  private readonly accountsService: IAccountsService;
  private readonly institutionsService: IInstitutionsService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;

  public constructor(
    repository: IOpenFinanceRepository,
    pluggy: IPluggyClient,
    cipher: ICipher,
    tokens: ITokenHasher,
    accountsService: IAccountsService,
    institutionsService: IInstitutionsService,
    idGenerator: IIdGenerator,
    clock: IClock,
  ) {
    super();
    this.repository = repository;
    this.pluggy = pluggy;
    this.cipher = cipher;
    this.tokens = tokens;
    this.accountsService = accountsService;
    this.institutionsService = institutionsService;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public async getCredentials(context: RequestContext): Promise<PluggyCredentialsStatus> {
    const credentials = await this.repository.findCredentials(context.userId);
    return {
      configured: credentials !== null,
      clientId: credentials?.clientId ?? null,
      updatedAt: credentials?.updatedAt ?? null,
    };
  }

  public async saveCredentials(
    body: SavePluggyCredentialsBody,
    context: RequestContext,
  ): Promise<PluggyCredentialsStatus> {
    const clientId = body.clientId.trim();
    const clientSecret = body.clientSecret.trim();
    // Testa no Pluggy antes de gravar: credencial errada nunca fica salva.
    const apiKey = await this.pluggy.authenticate(clientId, clientSecret);
    const saved = await this.repository.saveCredentials(
      context.userId,
      clientId,
      this.cipher.encrypt(clientSecret),
      this.idGenerator.generate(),
    );
    this.rememberApiKey(context.userId, apiKey);
    return { configured: true, clientId: saved.clientId, updatedAt: saved.updatedAt };
  }

  public async listConnections(context: RequestContext): Promise<OpenFinanceConnection[]> {
    const records = await this.repository.listConnections(context.userId);
    return records.map((record) => record.connection);
  }

  public async createConnection(
    body: CreateConnectionBody,
    context: RequestContext,
  ): Promise<OpenFinanceConnection> {
    await this.institutionsService.getActiveById(body.institutionId);
    const item = await this.pluggy.getItem(
      await this.apiKeyFor(context.userId),
      body.externalItemId.trim(),
    );
    const record = await this.repository.createConnection(
      {
        id: this.idGenerator.generate(),
        userId: context.userId,
        externalItemId: item.id,
        institutionId: body.institutionId,
        status: connectionStatusOf(item, this.clock.now()),
        consentExpiresAt: item.consentExpiresAt,
        webhookToken: this.tokens.generate(),
      },
      context.userId,
    );
    return record.connection;
  }

  public async updateConnection(
    id: string,
    body: UpdateConnectionBody,
    context: RequestContext,
  ): Promise<OpenFinanceConnection> {
    const current = await this.ownConnection(id, context);
    // Confere antes de mexer nas contas: com versão velha, nada muda.
    if (current.connection.updatedAt !== body.updatedAt) {
      throw new ConcurrentModificationException();
    }
    if (body.institutionId !== undefined) {
      await this.institutionsService.getActiveById(body.institutionId);
    }

    let changes: ConnectionChanges = {
      ...(body.institutionId !== undefined && { institutionId: body.institutionId }),
      ...(body.archived !== undefined && { archivedAt: body.archived ? this.clock.now() : null }),
    };
    const newItemId = body.externalItemId?.trim();
    if (newItemId !== undefined && newItemId !== current.connection.externalItemId) {
      // O itemId muda ao renovar o consentimento: confere o novo no Pluggy.
      const item = await this.pluggy.getItem(await this.apiKeyFor(context.userId), newItemId);
      changes = {
        ...changes,
        externalItemId: item.id,
        status: connectionStatusOf(item, this.clock.now()),
        consentExpiresAt: item.consentExpiresAt,
        lastError: null,
      };
    }

    if (body.archived === true) {
      // Desconectar: as contas vinculadas voltam a ser manuais (os lançamentos ficam).
      for (const link of await this.accountsService.listProviderLinks(id)) {
        await this.accountsService.setProviderLink(link.accountId, null, context);
      }
    }

    const updated = await this.repository.updateConnection(
      id,
      changes,
      body.updatedAt,
      context.userId,
    );
    if (!updated) {
      throw new ConcurrentModificationException();
    }
    return updated.connection;
  }

  public async listProviderAccounts(
    id: string,
    context: RequestContext,
  ): Promise<ProviderAccount[]> {
    const record = await this.ownConnection(id, context);
    const providerAccounts = await this.pluggy.listAccounts(
      await this.apiKeyFor(context.userId),
      record.connection.externalItemId,
    );
    return this.withLinks(providerAccounts, await this.currentLinks(id));
  }

  public async saveLinks(
    id: string,
    body: SaveConnectionLinksBody,
    context: RequestContext,
  ): Promise<ProviderAccount[]> {
    const record = await this.ownConnection(id, context);
    const providerAccounts = await this.pluggy.listAccounts(
      await this.apiKeyFor(context.userId),
      record.connection.externalItemId,
    );
    const accounts = await this.accountsService.list();
    const current = await this.currentLinks(id);

    // Estado final desejado: conta do app → conta do banco.
    const desired = new Map<string, string>();
    const toCreate: { provider: PluggyAccount; nickname: string }[] = [];
    for (const link of body.links) {
      const provider = providerAccounts.find((candidate) => candidate.id === link.externalId);
      if (!provider) throw new AccountLinkInvalidException();
      if (link.accountId) {
        const account = accounts.find((candidate) => candidate.id === link.accountId);
        const linkedToOtherConnection =
          account?.connectionId !== null && account?.connectionId !== id;
        if (
          !account ||
          desired.has(account.id) ||
          account.ownerId !== context.userId ||
          !account.isActive() ||
          account.type !== suggestedAccountType(provider) ||
          linkedToOtherConnection
        ) {
          throw new AccountLinkInvalidException();
        }
        desired.set(account.id, provider.id);
      } else if (link.createNickname?.trim()) {
        if (!suggestedAccountType(provider)) throw new AccountLinkInvalidException();
        toCreate.push({ provider, nickname: link.createNickname.trim() });
      }
    }
    const desiredExternalIds = new Set(desired.values());
    if (
      desiredExternalIds.size !== desired.size ||
      toCreate.some(({ provider }) => desiredExternalIds.has(provider.id))
    ) {
      throw new AccountLinkInvalidException();
    }

    // 1. Desliga o que muda ou sai; 2. liga o que é novo; 3. cria as contas novas.
    for (const [accountId, externalId] of current) {
      if (desired.get(accountId) !== externalId) {
        await this.accountsService.setProviderLink(accountId, null, context);
      }
    }
    for (const [accountId, externalId] of desired) {
      if (current.get(accountId) !== externalId) {
        await this.accountsService.setProviderLink(
          accountId,
          { connectionId: id, externalId },
          context,
        );
      }
    }
    for (const { provider, nickname } of toCreate) {
      await this.accountsService.createLinked(
        {
          ownerId: context.userId,
          institutionId: record.connection.institutionId,
          type: suggestedAccountType(provider)!,
          nickname,
          openingBalanceCents: balanceInAppSign(provider),
          openingBalanceDate: todayInSaoPaulo(this.clock.now()),
          providerLink: { connectionId: id, externalId: provider.id },
        },
        context,
      );
    }

    return this.withLinks(providerAccounts, await this.currentLinks(id));
  }

  /** A conexão de outra pessoa "não existe" para quem pede (G8). */
  private async ownConnection(id: string, context: RequestContext): Promise<ConnectionRecord> {
    const record = await this.repository.findConnection(id);
    if (!record || record.archivedAt !== null || record.userId !== context.userId) {
      throw new EntityNotFoundException('a conexão');
    }
    return record;
  }

  private async apiKeyFor(userId: string): Promise<string> {
    const cached = this.apiKeys.get(userId);
    if (cached && cached.expiresAt > this.clock.now().getTime()) {
      return cached.key;
    }
    const credentials = await this.repository.findCredentials(userId);
    if (!credentials) {
      throw new PluggyCredentialsMissingException();
    }
    const key = await this.pluggy.authenticate(
      credentials.clientId,
      this.cipher.decrypt(credentials.encryptedClientSecret),
    );
    this.rememberApiKey(userId, key);
    return key;
  }

  private rememberApiKey(userId: string, key: string): void {
    this.apiKeys.set(userId, { key, expiresAt: this.clock.now().getTime() + API_KEY_TTL_MS });
  }

  /** Conta do app → conta do banco, para esta conexão. */
  private async currentLinks(connectionId: string): Promise<Map<string, string>> {
    const links = await this.accountsService.listProviderLinks(connectionId);
    return new Map(links.map((link) => [link.accountId, link.externalId]));
  }

  private withLinks(
    providerAccounts: readonly PluggyAccount[],
    links: ReadonlyMap<string, string>,
  ): ProviderAccount[] {
    const accountByExternal = new Map([...links].map(([accountId, ext]) => [ext, accountId]));
    return providerAccounts.map((provider) => ({
      externalId: provider.id,
      suggestedType: suggestedAccountType(provider),
      name: provider.name,
      numberSuffix: numberSuffix(provider),
      balanceCents: balanceInAppSign(provider),
      linkedAccountId: accountByExternal.get(provider.id) ?? null,
    }));
  }
}
