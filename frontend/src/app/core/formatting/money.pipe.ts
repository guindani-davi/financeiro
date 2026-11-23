import { Pipe, type PipeTransform } from '@angular/core';
import { Money } from '@financeiro/shared';

/** Centavos → "R$ 1.234,56". */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  public transform(cents: number | null | undefined): string {
    return cents === null || cents === undefined ? '' : Money.fromCents(cents).format();
  }
}
