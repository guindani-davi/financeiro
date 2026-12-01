import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MoneyValue } from './money';

@Component({
  imports: [MoneyValue],
  template: `<app-money [value]="-123456" />`,
})
class Host {}

describe('MoneyValue', () => {
  it('separa os centavos para apagá-los', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent?.replace(/\s/g, ' ')).toBe('-R$ 1.234,56');
    expect(element.querySelector('.cents')?.textContent).toBe(',56');
  });
});
