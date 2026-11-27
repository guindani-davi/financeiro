import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { type NotificationList, NotificationType } from '@financeiro/shared';
import { of } from 'rxjs';
import { NotificationsApi } from '../../data/notifications.api';
import { NotificationCenter } from './notification-center';

const LIST: NotificationList = {
  unreadCount: 1,
  items: [
    {
      id: 'n1',
      type: NotificationType.COMMITMENT_DUE_SOON,
      title: 'Luz vence amanhã',
      body: 'Previsto: R$ 200,00.',
      link: '/planning/commitments',
      createdAt: '2026-11-27T10:00:00Z',
      readAt: null,
      resolvedAt: null,
    },
    {
      id: 'n2',
      type: NotificationType.CARD_BILL_DUE_SOON,
      title: 'Fatura do Nubank vence hoje',
      body: 'Em aberto: R$ 1.500,00.',
      link: '/accounts/acc/card',
      createdAt: '2026-11-26T10:00:00Z',
      readAt: null,
      resolvedAt: '2026-11-27T10:00:00Z',
    },
  ],
};

describe('NotificationCenter', () => {
  let fixture: ComponentFixture<NotificationCenter>;
  const read: string[] = [];

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  beforeEach(async () => {
    read.length = 0;
    TestBed.configureTestingModule({
      imports: [NotificationCenter],
      providers: [
        provideRouter([]),
        {
          provide: NotificationsApi,
          useValue: {
            list: () => of(LIST),
            markRead: (id: string) => {
              read.push(id);
              return of(undefined);
            },
            markAllRead: () => of(undefined),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(NotificationCenter);
    await settle();
  });

  it('lista os avisos; o resolvido aparece marcado', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Luz vence amanhã');
    expect(text).toContain('resolvido');
    expect(text).toContain('Marcar todos como lidos');
  });

  it('abrir marca como lido e vai para o assunto', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const first = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'li button',
    )!;
    first.click();
    await settle();
    expect(read).toEqual(['n1']);
    expect(navigate).toHaveBeenCalledWith('/planning/commitments');
  });
});
