import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AccountType, CardCompetence } from '@financeiro/shared';
import { Session } from '../../../../core/session/session';
import { SessionStore } from '../../../../core/session/session.store';
import { CardSettings } from './card-settings';

const ME = { id: 'me', name: 'Davi', email: 'davi@example.com' };

const card = (id: string, ownerId: string | null, closingDay: number, dueDay: number) => ({
  id,
  ownerId,
  institutionId: 'inst',
  type: AccountType.CREDIT_CARD,
  nickname: `Cartão ${id}`,
  openingBalanceCents: 0,
  openingBalanceDate: '2026-01-01',
  currentBalanceCents: 0,
  archivedAt: null,
  updatedAt: '2026-01-01T00:00:00Z',
  closingDay,
  dueDay,
});

describe('CardSettings', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<CardSettings>;
  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => root().textContent?.replace(/\s+/g, ' ') ?? '';

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T12:00:00Z'));
    TestBed.configureTestingModule({
      imports: [CardSettings],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(SessionStore).start(new Session('token', new Date('2027-01-01'), ME));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CardSettings);
    fixture.detectChanges();
    http.expectOne('/api/users/me/card-competence').flush({
      data: { mode: CardCompetence.DUE_MONTH },
    });
    await Promise.resolve();
    await Promise.resolve();
    http.expectOne('/api/accounts').flush({
      data: [card('nubank', 'me', 1, 8), card('casal', null, 29, 5), card('josy', 'josy', 29, 5)],
    });
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  });

  afterEach(() => {
    vi.useRealTimers();
    http.verify();
  });

  it('mostra a escolha e, nos cartões do usuário, o mês em que as compras contam', async () => {
    expect(root().querySelector<HTMLInputElement>('input[value="due_month"]')?.checked).toBe(true);
    expect(text()).toContain('Cartão nubank');
    expect(text()).not.toContain('Cartão casal');
    expect(text()).not.toContain('Cartão josy');
    // Hoje (10/12) a fatura aberta do Nubank é a das compras de 01/12 a 31/12, que vence 08/01.
    expect(text()).toContain('compras de 01/12 a 31/12 (vencem em 08/01) contam em janeiro');

    root().querySelector<HTMLInputElement>('input[value="month_before_due"]')!.click();
    await fixture.whenStable();
    expect(text()).toContain('contam em dezembro');
  });

  it('salva a escolha', async () => {
    root().querySelector<HTMLInputElement>('input[value="month_before_due"]')!.click();
    await fixture.whenStable();
    root().querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    const request = http.expectOne('/api/users/me/card-competence');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ mode: CardCompetence.MONTH_BEFORE_DUE });
    request.flush({ data: { mode: CardCompetence.MONTH_BEFORE_DUE } });
    await fixture.whenStable();
    expect(text()).toContain('Escolha salva');
  });
});
