import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { HistoryAction, type HistoryEvent, HistoryKind } from '@financeiro/shared';
import { of } from 'rxjs';
import { HistoryApi, RecordHistory } from './record-history';

const EVENTS: HistoryEvent[] = [
  {
    occurredAt: '2026-11-30T15:05:00Z',
    userName: 'Josy',
    action: HistoryAction.UPDATED,
    changes: [{ subject: 'Descrição', before: 'Feira', after: 'Feira grande' }],
  },
  {
    occurredAt: '2026-11-29T12:00:00Z',
    userName: 'Davi',
    action: HistoryAction.CREATED,
    changes: [
      { subject: 'Item Mercado', before: null, after: 'Valor: R$ 15,00' },
      { subject: 'Item Bar', before: 'Valor: R$ 5,00', after: null },
    ],
  },
];

describe('RecordHistory', () => {
  let fixture: ComponentFixture<RecordHistory>;
  const calls: [HistoryKind, string][] = [];
  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => root().textContent?.replace(/\s+/g, ' ') ?? '';
  const settle = async () => {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  };

  beforeEach(async () => {
    calls.length = 0;
    TestBed.configureTestingModule({
      imports: [RecordHistory],
      providers: [
        {
          provide: HistoryApi,
          useValue: {
            history: (kind: HistoryKind, id: string) => {
              calls.push([kind, id]);
              return of(EVENTS);
            },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(RecordHistory);
    fixture.componentRef.setInput('kind', HistoryKind.TRANSACTION);
    fixture.componentRef.setInput('recordId', 't1');
    await settle();
  });

  it('só carrega ao abrir, e mostra quem, quando e o que mudou', async () => {
    expect(calls).toEqual([]);
    root().querySelector('button')!.click();
    await settle();
    expect(calls).toEqual([[HistoryKind.TRANSACTION, 't1']]);
    expect(text()).toContain('30/11/2026, 12:05 · Josy alterou');
    expect(text()).toContain('Descrição: Feira → Feira grande');
    expect(text()).toContain('Davi criou');
    expect(text()).toContain('Item Mercado: Valor: R$ 15,00');
    expect(text()).toContain('Item Bar: Valor: R$ 5,00 (removido)');
  });
});
