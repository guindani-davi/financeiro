import { TestBed } from '@angular/core/testing';
import { DomainExceptionCode } from '@financeiro/shared';
import { NEVER, throwError } from 'rxjs';
import { ApiError } from '../http/api-error';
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

  it('usa a Web Locks API quando existe, com espera máxima pela trava', async () => {
    const request = vi.fn((_name: string, _options: unknown, task: () => Promise<boolean>) =>
      task(),
    );
    vi.stubGlobal('navigator', { locks: { request } });
    try {
      await refresher.refresh();
      expect(request).toHaveBeenCalledWith(
        TokenRefresher.LOCK_NAME,
        { signal: expect.any(AbortSignal) },
        expect.any(Function),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('se a trava não vem a tempo, renova sem ela', async () => {
    const request = vi.fn(() =>
      Promise.reject(new DOMException('a trava não veio', 'TimeoutError')),
    );
    vi.stubGlobal('navigator', { locks: { request } });
    try {
      await expect(refresher.refresh()).resolves.toBe(true);
      expect(api.refreshCalls).toBe(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('repete uma vez em falha de rede ou do servidor', async () => {
    const original = api.refresh.bind(api);
    vi.spyOn(api, 'refresh')
      .mockReturnValueOnce(
        throwError(() => new ApiError(DomainExceptionCode.INTERNAL_ERROR, 'Sem conexão.', 0)),
      )
      .mockImplementation(original);

    await expect(refresher.refresh()).resolves.toBe(true);
    expect(session.isAuthenticated()).toBe(true);
  });

  it('não repete quando o servidor recusa o token (401)', async () => {
    api.refreshWorks = false;
    await expect(refresher.refresh()).resolves.toBe(false);
    expect(api.refreshCalls).toBe(1);
  });

  it('desiste da tentativa que não responde e tenta de novo', async () => {
    vi.useFakeTimers();
    try {
      const original = api.refresh.bind(api);
      vi.spyOn(api, 'refresh').mockReturnValueOnce(NEVER).mockImplementation(original);

      const result = refresher.refresh();
      await vi.advanceTimersByTimeAsync(TokenRefresher.TIMEOUT_MS);
      await expect(result).resolves.toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
