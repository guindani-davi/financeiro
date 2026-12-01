import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { type Refreshable, refreshOnEnter } from './refresh-on-enter';

@Injectable()
class CountingStore implements Refreshable {
  public calls = 0;

  public refresh(): void {
    this.calls++;
  }
}

describe('refreshOnEnter', () => {
  it('atualiza o store e deixa entrar', () => {
    TestBed.configureTestingModule({ providers: [CountingStore] });
    const guard = refreshOnEnter(CountingStore);

    const allowed = TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );

    expect(allowed).toBe(true);
    expect(TestBed.inject(CountingStore).calls).toBe(1);
  });
});
