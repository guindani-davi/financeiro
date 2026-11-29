import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  Account,
  AccountSource,
  AccountType,
  ConnectionStatus,
  type CreateConnectionBody,
  type OpenFinanceConnection,
  type PluggyCredentialsStatus,
  type ProviderAccount,
  type SaveConnectionLinksBody,
  type SavePluggyCredentialsBody,
  type SyncRunSummary,
  SyncStatus,
  type UpdateConnectionBody,
} from '@financeiro/shared';
import { type Observable, of } from 'rxjs';
import { Session } from '../../../../core/session/session';
import { SessionStore } from '../../../../core/session/session.store';
import { DAVI, FakeAccountsApi, ITAU, JOSY } from '../../../../testing/fake-accounts.api';
import { IAccountsApi } from '../../../accounts/data/i.accounts.api';
import { IOpenFinanceApi } from '../../data/i.open-finance.api';
import { OpenFinanceStore } from '../../state/open-finance.store';
import { OpenFinanceSettings } from './open-finance-settings';

const CONNECTION: OpenFinanceConnection = {
  id: 'conn-1',
  externalItemId: 'item-123',
  institutionId: ITAU.id,
  status: ConnectionStatus.ACTIVE,
  consentExpiresAt: '2027-11-01T00:00:00.000Z',
  lastSyncedAt: null,
  lastError: null,
  lastRun: null,
  updatedAt: '2026-11-23T12:00:00.000Z',
};

const PROVIDERS: ProviderAccount[] = [
  {
    externalId: 'ext-bank',
    suggestedType: AccountType.CHECKING,
    name: 'Conta Corrente',
    numberSuffix: '3456',
    balanceCents: 123_456,
    linkedAccountId: null,
  },
  {
    externalId: 'ext-card',
    suggestedType: AccountType.CREDIT_CARD,
    name: 'Cartão',
    numberSuffix: '5555',
    balanceCents: -78_910,
    linkedAccountId: null,
  },
];

class FakeOpenFinanceApi extends IOpenFinanceApi {
  public credentials: PluggyCredentialsStatus = {
    configured: false,
    clientId: null,
    updatedAt: null,
  };
  public connections: OpenFinanceConnection[] = [];
  public readonly savedCredentials: SavePluggyCredentialsBody[] = [];
  public readonly savedLinks: SaveConnectionLinksBody[] = [];
  public readonly synced: string[] = [];

  public getCredentials(): Observable<PluggyCredentialsStatus> {
    return of(this.credentials);
  }

  public saveCredentials(body: SavePluggyCredentialsBody): Observable<PluggyCredentialsStatus> {
    this.savedCredentials.push(body);
    this.credentials = {
      configured: true,
      clientId: body.clientId,
      updatedAt: CONNECTION.updatedAt,
    };
    return of(this.credentials);
  }

  public listConnections(): Observable<OpenFinanceConnection[]> {
    return of([...this.connections]);
  }

  public createConnection(body: CreateConnectionBody): Observable<OpenFinanceConnection> {
    const created = { ...CONNECTION, ...body };
    this.connections.push(created);
    return of(created);
  }

  public updateConnection(
    _id: string,
    _body: UpdateConnectionBody,
  ): Observable<OpenFinanceConnection> {
    return of(CONNECTION);
  }

  public listProviderAccounts(): Observable<ProviderAccount[]> {
    return of(PROVIDERS);
  }

  public sync(id: string): Observable<SyncRunSummary> {
    this.synced.push(id);
    const run: SyncRunSummary = {
      id: 'run-1',
      startedAt: '2026-11-23T12:00:00.000Z',
      finishedAt: '2026-11-23T12:00:05.000Z',
      status: SyncStatus.SUCCESS,
      inserted: 3,
      updated: 1,
      canceled: 0,
      divergences: [{ accountId: 'acc-mine', appBalanceCents: 10_000, bankBalanceCents: 12_000 }],
      error: null,
    };
    this.connections = this.connections.map((connection) => ({ ...connection, lastRun: run }));
    return of(run);
  }

  public saveLinks(_id: string, body: SaveConnectionLinksBody): Observable<ProviderAccount[]> {
    this.savedLinks.push(body);
    return of(PROVIDERS);
  }

  public backfills: { accountId: string; fromDate: string }[] = [];

  public backfill(accountId: string, body: { fromDate: string }) {
    this.backfills.push({ accountId, fromDate: body.fromDate });
    return of({
      inserted: 2,
      updated: 0,
      openingBalanceDate: '2026-10-31',
      openingBalanceCents: 0,
    });
  }
}

describe('OpenFinanceSettings', () => {
  let api: FakeOpenFinanceApi;
  let accountsApi: FakeAccountsApi;
  let fixture: ComponentFixture<OpenFinanceSettings>;

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  async function render(): Promise<HTMLElement> {
    fixture = TestBed.createComponent(OpenFinanceSettings);
    await settle();
    return fixture.nativeElement as HTMLElement;
  }

  function type(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  function choose(select: HTMLSelectElement, value: string): void {
    select.value = value;
    select.dispatchEvent(new Event('change'));
  }

  function button(root: HTMLElement, label: string): HTMLButtonElement {
    const found = [...root.querySelectorAll('button')].find(
      (candidate) => candidate.textContent?.trim() === label,
    );
    if (!found) throw new Error(`botão "${label}" não encontrado`);
    return found;
  }

  beforeEach(() => {
    api = new FakeOpenFinanceApi();
    accountsApi = new FakeAccountsApi();
    accountsApi.accounts.push(
      new Account(
        'acc-mine',
        DAVI.id,
        ITAU.id,
        AccountType.CHECKING,
        'Itaú do Davi',
        0,
        '2026-11-01',
        0,
        null,
        'v1',
      ),
      new Account(
        'acc-josy',
        JOSY.id,
        ITAU.id,
        AccountType.CHECKING,
        'Itaú da Josy',
        0,
        '2026-11-01',
        0,
        null,
        'v1',
      ),
      new Account(
        'acc-other-conn',
        DAVI.id,
        ITAU.id,
        AccountType.CHECKING,
        'Já vinculada',
        0,
        '2026-11-01',
        0,
        null,
        'v1',
        AccountSource.OPEN_FINANCE,
        'conn-other',
      ),
    );
    TestBed.configureTestingModule({
      imports: [OpenFinanceSettings],
      providers: [
        provideRouter([]),
        OpenFinanceStore,
        { provide: IOpenFinanceApi, useValue: api },
        { provide: IAccountsApi, useValue: accountsApi },
      ],
    });
    TestBed.inject(SessionStore).start(new Session('token', new Date('2026-12-01'), DAVI));
  });

  it('salva as credenciais e esconde o secret depois', async () => {
    const root = await render();
    const connect = button(root, 'Conectar');
    expect(connect.disabled).toBe(true);
    expect(root.textContent).toContain('Configure as credenciais antes de conectar.');

    const [clientId, secret] = root.querySelectorAll<HTMLInputElement>('form input');
    type(clientId!, 'client-davi');
    type(secret!, 'segredo');
    expect(secret!.type).toBe('password');
    await settle();
    button(root, 'Testar e salvar').click();
    await settle();

    expect(api.savedCredentials).toEqual([{ clientId: 'client-davi', clientSecret: 'segredo' }]);
    expect(root.textContent).toContain('client-davi');
    expect(root.textContent).not.toContain('segredo');
    expect(root.textContent).toContain('Trocar credenciais');
  });

  it('vincula contas: só oferece as próprias, do mesmo tipo e livres', async () => {
    api.credentials = {
      configured: true,
      clientId: 'client-davi',
      updatedAt: CONNECTION.updatedAt,
    };
    api.connections = [CONNECTION];
    const root = await render();
    expect(root.textContent).toContain('Itaú');
    expect(root.textContent).toContain('Ativa');

    button(root, 'Contas do banco').click();
    await settle();

    const selects = root.querySelectorAll<HTMLSelectElement>('select[aria-label^="Destino"]');
    expect(selects).toHaveLength(2);
    const bankOptions = [...selects[0]!.options].map((option) => option.textContent?.trim());
    expect(bankOptions).toEqual(['Não importar', 'Criar conta nova', 'Itaú do Davi']);
    const cardOptions = [...selects[1]!.options].map((option) => option.textContent?.trim());
    expect(cardOptions).toEqual(['Não importar', 'Criar conta nova']);

    choose(selects[0]!, 'acc-mine');
    choose(selects[1]!, 'new');
    await settle();
    const nickname = root.querySelector<HTMLInputElement>('input[aria-label^="Apelido"]');
    expect(nickname?.value).toBe('Itaú Cartão');
    type(nickname!, 'Cartão Itaú');

    button(root, 'Salvar vínculos').click();
    await settle();
    expect(api.savedLinks).toEqual([
      {
        links: [
          { externalId: 'ext-bank', accountId: 'acc-mine' },
          { externalId: 'ext-card', createNickname: 'Cartão Itaú' },
        ],
      },
    ]);
  });

  it('sincroniza agora e mostra o resultado e a divergência de saldo', async () => {
    api.credentials = {
      configured: true,
      clientId: 'client-davi',
      updatedAt: CONNECTION.updatedAt,
    };
    api.connections = [CONNECTION];
    const root = await render();

    button(root, 'Sincronizar agora').click();
    await settle();

    expect(api.synced).toEqual(['conn-1']);
    expect(root.textContent).toContain('Sincronizado: 3 novas, 1 atualizada, 0 canceladas.');
    expect(root.textContent).toContain('Última importação: 3 novas, 1 atualizada, 0 canceladas.');
    expect(root.textContent).toMatch(/Saldo de Itaú do Davi: no app\s*R\$\s*100,00/);
  });

  it('importa lançamentos anteriores ao saldo inicial de uma conta vinculada', async () => {
    api.credentials = {
      configured: true,
      clientId: 'client-davi',
      updatedAt: CONNECTION.updatedAt,
    };
    api.connections = [{ ...CONNECTION, id: 'conn-other' }];
    const root = await render();

    const from = root.querySelector<HTMLInputElement>('details input[type="date"]')!;
    from.value = '2026-11-01';
    from.dispatchEvent(new Event('input'));
    await settle();
    button(root, 'Importar').click();
    await settle();

    expect(api.backfills).toEqual([{ accountId: 'acc-other-conn', fromDate: '2026-11-01' }]);
    expect(root.textContent).toContain('o saldo inicial passou para 31/10/2026');
  });
});
