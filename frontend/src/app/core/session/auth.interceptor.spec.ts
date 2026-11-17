import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { createSession, FakeAuthApi } from '../../testing/fake-auth.api';
import { authInterceptor } from './auth.interceptor';
import { IAuthApi } from './i.auth.api';
import { SessionStore } from './session.store';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let api: FakeAuthApi;
  let session: SessionStore;
  let navigateByUrl: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    api = new FakeAuthApi();
    navigateByUrl = vi.fn(() => Promise.resolve(true));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: IAuthApi, useValue: api },
        { provide: Router, useValue: { navigateByUrl } },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionStore);
    session.start(createSession('access-1'));
  });

  afterEach(() => backend.verify());

  it('envia o access token nas chamadas à API', async () => {
    const response = firstValueFrom(http.get('/api/users/me'));
    const request = backend.expectOne('/api/users/me');
    expect(request.request.headers.get('Authorization')).toBe('Bearer access-1');
    request.flush({ data: {} });
    await response;
  });

  it('não envia token para as rotas de autenticação nem para fora da API', async () => {
    const auth = firstValueFrom(http.post('/api/auth/refresh', {}));
    backend.expectOne('/api/auth/refresh').flush({});
    await auth;

    const external = firstValueFrom(http.get('/assets/x.json'));
    const request = backend.expectOne('/assets/x.json');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
    await external;
  });

  it('num 401, renova a sessão e repete a chamada com o novo token', async () => {
    const response = firstValueFrom(http.get('/api/users/me'));
    backend.expectOne('/api/users/me').flush({}, { status: 401, statusText: 'Unauthorized' });

    await vi.waitFor(() => {
      const retry = backend.expectOne('/api/users/me');
      expect(retry.request.headers.get('Authorization')).toBe('Bearer access-2');
      retry.flush({ data: { ok: true } });
    });
    await expect(response).resolves.toEqual({ data: { ok: true } });
    expect(api.refreshCalls).toBe(1);
  });

  it('se a renovação falhar, limpa a sessão e manda para o login', async () => {
    api.refreshWorks = false;
    const response = firstValueFrom(http.get('/api/users/me'));
    backend.expectOne('/api/users/me').flush({}, { status: 401, statusText: 'Unauthorized' });

    await expect(response).rejects.toMatchObject({ status: 401 });
    expect(session.isAuthenticated()).toBe(false);
    expect(navigateByUrl).toHaveBeenCalledWith('/login');
  });
});
