import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { type Account, AccountType, type InvestmentsOverview } from '@financeiro/shared';
import { of } from 'rxjs';
import { InvestmentsApi } from '../../data/investments.api';
import { InvestmentsOverviewPage } from './investments-overview';

const ACCOUNTS = [
  { id: 'box', type: AccountType.INVESTMENT, nickname: 'Caixinha Turbo', archivedAt: null },
  { id: 'old', type: AccountType.INVESTMENT, nickname: 'Caixinha antiga', archivedAt: 'x' },
  { id: 'chk', type: AccountType.CHECKING, nickname: 'Conta Nubank', archivedAt: 'x' },
] as unknown as Account[];

const OVERVIEW: InvestmentsOverview = {
  balances: [{ accountId: 'box', balanceCents: 122_500, snapshotDate: '2026-10-25' }],
  months: [],
};

describe('InvestmentsOverviewPage', () => {
  let fixture: ComponentFixture<InvestmentsOverviewPage>;
  const root = () => fixture.nativeElement as HTMLElement;
  const settle = async () => {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };
  const archivedList = () => root().querySelector('ul[aria-label="Caixinhas arquivadas"]');

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [InvestmentsOverviewPage],
      providers: [
        provideRouter([]),
        {
          provide: InvestmentsApi,
          useValue: { overview: () => of(OVERVIEW), listAccounts: () => of(ACCOUNTS) },
        },
      ],
    });
    fixture = TestBed.createComponent(InvestmentsOverviewPage);
    await settle();
  });

  it('esconde as arquivadas até marcar "Mostrar arquivadas", e cada uma abre a caixinha', async () => {
    expect(archivedList()).toBeNull();
    expect(root().textContent).not.toContain('Caixinha antiga');

    const toggle = root().querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    toggle.checked = true;
    toggle.dispatchEvent(new Event('change'));
    await settle();

    const links = [...archivedList()!.querySelectorAll('a')];
    expect(links.map((link) => link.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Caixinha antigaarquivada',
    ]);
    expect(links[0]!.getAttribute('href')).toBe('/old');
  });
});
