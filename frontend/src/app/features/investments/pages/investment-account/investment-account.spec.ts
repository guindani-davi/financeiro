import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  type Account,
  AccountType,
  type CreateInvestmentMovementBody,
  type InvestmentAccountDetail,
  InvestmentMovementKind,
  type SaveInvestmentSnapshotBody,
} from '@financeiro/shared';
import { DomainExceptionCode } from '@financeiro/shared';
import { of, throwError } from 'rxjs';
import { ApiError } from '../../../../core/http/api-error';
import { ConfirmService } from '../../../../ui/confirm-dialog/confirm.service';
import { InvestmentsApi } from '../../data/investments.api';
import { InvestmentAccountPage } from './investment-account';

const ACCOUNTS = [
  {
    id: 'box',
    type: AccountType.INVESTMENT,
    nickname: 'Caixinha Turbo',
    archivedAt: null,
    updatedAt: 'v1',
  },
  {
    id: 'chk',
    ownerId: 'davi',
    type: AccountType.CHECKING,
    nickname: 'Conta Nubank',
    archivedAt: null,
  },
  {
    id: 'chk-josy',
    ownerId: 'josy',
    type: AccountType.CHECKING,
    nickname: 'Conta Itaú',
    archivedAt: null,
  },
  {
    id: 'chk-old',
    ownerId: 'davi',
    type: AccountType.CHECKING,
    nickname: 'Antiga',
    archivedAt: 'x',
  },
] as unknown as Account[];

const DETAIL: InvestmentAccountDetail = {
  balance: { accountId: 'box', balanceCents: 122_500, snapshotDate: '2026-10-25' },
  months: [
    {
      accountId: 'box',
      referenceMonth: '2026-10-01',
      startCents: 100_000,
      endCents: 122_500,
      depositsCents: 50_000,
      withdrawalsCents: 30_000,
      adjustmentsCents: 0,
      incomeTaxCents: 1_000,
      iofCents: 200,
      endSnapshotDate: '2026-10-25',
      yieldCents: 2_500,
    },
    {
      accountId: 'box',
      referenceMonth: '2026-11-01',
      startCents: 122_500,
      endCents: 122_500,
      depositsCents: 0,
      withdrawalsCents: 0,
      adjustmentsCents: 0,
      incomeTaxCents: 0,
      iofCents: 0,
      endSnapshotDate: null,
      yieldCents: null,
    },
  ],
  snapshots: [
    {
      id: 'snap',
      accountId: 'box',
      snapshotDate: '2026-10-25',
      balanceCents: 122_500,
      updatedAt: 'x',
    },
  ],
  movements: [
    {
      id: 'mov',
      accountId: 'box',
      kind: InvestmentMovementKind.WITHDRAWAL,
      movementDate: '2026-10-20',
      grossCents: 30_000,
      incomeTaxCents: 1_000,
      iofCents: 200,
      netCents: 28_800,
      counterpartAccountId: 'chk',
      description: null,
      createdAt: 'x',
    },
  ],
};

describe('InvestmentAccountPage', () => {
  let fixture: ComponentFixture<InvestmentAccountPage>;
  const snapshots: SaveInvestmentSnapshotBody[] = [];
  const movements: CreateInvestmentMovementBody[] = [];
  const renames: { accountId: string; nickname: string; updatedAt: string }[] = [];
  let accountLoads = 0;
  let renameError: unknown = null;
  let boxArchivedAt: string | null = null;
  const deleted: string[] = [];

  const text = () => (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
  const element = <T extends HTMLElement>(selector: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(selector)!;
  const type = (selector: string, value: string) => {
    const input = element<HTMLInputElement | HTMLSelectElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('change'));
  };
  const button = (label: string) =>
    [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (candidate) => candidate.textContent?.trim() === label,
    )!;
  const settle = async () => {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    snapshots.length = 0;
    movements.length = 0;
    renames.length = 0;
    accountLoads = 0;
    renameError = null;
    boxArchivedAt = null;
    deleted.length = 0;
    TestBed.configureTestingModule({
      imports: [InvestmentAccountPage],
      providers: [
        provideRouter([]),
        {
          provide: InvestmentsApi,
          useValue: {
            listAccounts: () => {
              accountLoads += 1;
              return of(
                ACCOUNTS.map((account) =>
                  account.id === 'box' ? { ...account, archivedAt: boxArchivedAt } : account,
                ),
              );
            },
            listUsers: () =>
              of([
                { id: 'davi', name: 'Davi' },
                { id: 'josy', name: 'Josy' },
              ]),
            renameAccount: (accountId: string, nickname: string, updatedAt: string) => {
              renames.push({ accountId, nickname, updatedAt });
              if (renameError) return throwError(() => renameError);
              return of({ ...ACCOUNTS[0], nickname, updatedAt: 'v2' });
            },
            detail: () => of(DETAIL),
            saveSnapshot: (_: string, body: SaveInvestmentSnapshotBody) => {
              snapshots.push(body);
              return of(DETAIL.snapshots[0]);
            },
            createMovement: (_: string, body: CreateInvestmentMovementBody) => {
              movements.push(body);
              return of(DETAIL.movements[0]);
            },
            archiveMovement: (_: string, id: string) => {
              deleted.push(`movement:${id}`);
              return of(undefined);
            },
            deleteSnapshot: (_: string, id: string) => {
              deleted.push(`snapshot:${id}`);
              return of(undefined);
            },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(InvestmentAccountPage);
    fixture.componentRef.setInput('accountId', 'box');
    await settle();
  });

  it('mostra o saldo do retrato, o rendimento do mês e "sem dados" sem retrato', () => {
    expect(text()).toContain('Caixinha Turbo');
    expect(text()).toMatch(/R\$\s*1\.225,00/);
    expect(text()).toContain('retrato de 25/10/2026');
    expect(text()).toMatch(/R\$\s*25,00/);
    expect(text()).toContain('sem dados');
    expect(text()).toMatch(/líquido R\$\s*288,00/);
    expect(text()).toContain('Conta Nubank');
  });

  it('registra o retrato do dia', async () => {
    button('Registrar saldo').click();
    await settle();
    type('#snapshot-date', '2026-11-30');
    type('#snapshot-value', '1.240,00');
    element<HTMLFormElement>('form[aria-label="Registrar saldo"]').requestSubmit();
    await settle();
    expect(snapshots).toEqual([{ snapshotDate: '2026-11-30', balanceCents: 124_000 }]);
  });

  it('o resgate envia bruto, IR, IOF e a conta, e mostra o líquido', async () => {
    button('Aporte ou resgate').click();
    await settle();
    // Abre como aporte, com a conta corrente já escolhida.
    expect(element<HTMLSelectElement>('#movement-kind').value).toBe(InvestmentMovementKind.DEPOSIT);
    expect(element<HTMLSelectElement>('#movement-account').value).toBe('chk');
    type('#movement-kind', InvestmentMovementKind.WITHDRAWAL);
    await settle();
    type('#movement-date', '2026-11-28');
    type('#movement-gross', '300,00');
    type('#movement-ir', '10,00');
    type('#movement-iof', '2,00');
    await settle();
    expect(element('#movement-net').textContent).toMatch(/R\$\s*288,00/);
    element<HTMLFormElement>('form[aria-label="Aporte ou resgate"]').requestSubmit();
    await settle();
    expect(movements).toEqual([
      {
        kind: InvestmentMovementKind.WITHDRAWAL,
        movementDate: '2026-11-28',
        grossCents: 30_000,
        incomeTaxCents: 1_000,
        iofCents: 200,
        counterpartAccountId: 'chk',
      },
    ]);
  });

  it('a conta corrente do aporte ou resgate vem agrupada por dono, só com o apelido', async () => {
    button('Aporte ou resgate').click();
    await settle();
    const groups = [
      ...element<HTMLSelectElement>('#movement-account').querySelectorAll('optgroup'),
    ].map((group) => [
      group.label,
      [...group.querySelectorAll('option')].map((option) => option.textContent?.trim()),
    ]);
    expect(groups).toEqual([
      ['Davi', ['Conta Nubank']],
      ['Josy', ['Conta Itaú']],
    ]);
  });

  it('caixinha arquivada: avisa, esconde os lançamentos e o renomear, mas deixa excluir', async () => {
    boxArchivedAt = '2026-12-01T00:00:00Z';
    fixture = TestBed.createComponent(InvestmentAccountPage);
    fixture.componentRef.setInput('accountId', 'box');
    await settle();
    expect(text()).toContain(
      'Caixinha arquivada: dá para excluir movimentos e retratos. Para lançar, reative em Contas',
    );
    expect(button('Registrar saldo')).toBeUndefined();
    expect(button('Aporte ou resgate')).toBeUndefined();
    expect(element('button[aria-label="Renomear caixinha"]')).toBeNull();

    const confirm = TestBed.inject(ConfirmService);
    const excluir = () =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].filter(
        (candidate) => candidate.textContent?.trim() === 'Excluir',
      );
    expect(excluir()).toHaveLength(2);
    excluir()[0]!.click();
    confirm.answer(true);
    await settle();
    excluir()[1]!.click();
    confirm.answer(true);
    await settle();
    expect(deleted).toEqual(['movement:mov', 'snapshot:snap']);
  });

  describe('renomear', () => {
    const renameButton = () => element<HTMLButtonElement>('button[aria-label="Renomear caixinha"]');
    const nameInput = () => element<HTMLInputElement>('#investment-name');
    const submitName = async () => {
      element<HTMLFormElement>('form[aria-label="Renomear caixinha"]').requestSubmit();
      await settle();
    };
    const heading = () => element('h1').textContent?.trim();

    beforeEach(async () => {
      renameButton().click();
      await settle();
    });

    it('abre com o nome atual e salva só o apelido com a versão da conta', async () => {
      expect(nameInput().value).toBe('Caixinha Turbo');
      type('#investment-name', '  Reserva de emergência  ');
      await submitName();
      expect(renames).toEqual([
        { accountId: 'box', nickname: 'Reserva de emergência', updatedAt: 'v1' },
      ]);
      expect(nameInput()).toBeNull();
      expect(heading()).toBe('Reserva de emergência');
    });

    it('não aceita nome vazio nem maior que 60 caracteres', async () => {
      type('#investment-name', '   ');
      await submitName();
      expect(text()).toContain('Informe o nome da caixinha');
      type('#investment-name', 'x'.repeat(61));
      await submitName();
      expect(text()).toContain('O nome pode ter até 60 caracteres');
      expect(renames).toEqual([]);
      expect(nameInput()).not.toBeNull();
    });

    it('Cancelar e Esc voltam ao nome sem chamar a API', async () => {
      type('#investment-name', 'Outro nome');
      button('Cancelar').click();
      await settle();
      expect(heading()).toBe('Caixinha Turbo');

      renameButton().click();
      await settle();
      expect(nameInput().value).toBe('Caixinha Turbo');
      nameInput().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await settle();
      expect(nameInput()).toBeNull();
      expect(renames).toEqual([]);
    });

    it('o mesmo nome só fecha, sem chamar a API', async () => {
      await submitName();
      expect(nameInput()).toBeNull();
      expect(renames).toEqual([]);
    });

    it('alteração simultânea: mostra a mensagem, mantém o rascunho e recarrega a conta', async () => {
      renameError = new ApiError(
        DomainExceptionCode.CONCURRENT_MODIFICATION,
        'Alguém alterou este registro.',
        409,
      );
      const loadsBefore = accountLoads;
      type('#investment-name', 'Novo nome');
      await submitName();
      expect(text()).toContain('Alguém alterou este registro.');
      expect(nameInput().value).toBe('Novo nome');
      expect(accountLoads).toBe(loadsBefore + 1);
    });
  });
});
