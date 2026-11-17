import { TestBed } from '@angular/core/testing';
import { FakeAuthApi } from '../../testing/fake-auth.api';
import { IAuthApi } from './i.auth.api';
import { SessionStore } from './session.store';
import { TokenRefresher } from './token-refresher';

describe('TokenRefresher', () => {
  let api: FakeAuthApi;
  let refresher: TokenRefresher;
  let session: SessionStore;

  beforeEach(() => {
    api = new FakeAuthApi();
    TestBed.configureTestingModule({ providers: [{ provide: IAuthApi, useValue: api }] });
    refresher = TestBed.inject(TokenRefresher);
    session = TestBed.inject(SessionStore);
  });

  it('renova e inicia a sessão', async () => {
    await expect(refresher.refresh()).resolves.toBe(true);
    expect(session.isAuthenticated()).toBe(true);
    expect(session.accessToken()).toBe('access-2');
  });

  it('chamadas simultâneas compartilham uma única renovação', async () => {
    const results = await Promise.all([
      refresher.refresh(),
      refresher.refresh(),
      refresher.refresh(),
    ]);
    expect(results).toEqual([true, true, true]);
    expect(api.refreshCalls).toBe(1);
  });

  it('falha na renovação limpa a sessão', async () => {
    await refresher.refresh();
    api.refreshWorks = false;

    await expect(refresher.refresh()).resolves.toBe(false);
    expect(session.isAuthenticated()).toBe(false);
  });

  it('usa a Web Locks API quando existe, para coordenar as abas', async () => {
    const request = vi.fn((_name: string, task: () => Promise<boolean>) => task());
    vi.stubGlobal('navigator', { locks: { request } });
    try {
      await refresher.refresh();
      expect(request).toHaveBeenCalledWith(TokenRefresher.LOCK_NAME, expect.any(Function));
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
