import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { DEFAULT_APPEARANCE, ThemeMode } from '@financeiro/shared';
import { APPEARANCE_STORAGE_KEY, ThemeService } from './theme.service';

describe('ThemeService', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function flushEffects(): void {
    TestBed.tick();
  }

  it('sem escolha, usa o padrão e aplica no <html>', () => {
    const service = TestBed.inject(ThemeService);
    flushEffects();
    expect(service.appearance()).toEqual(DEFAULT_APPEARANCE);
    expect(['light', 'dark']).toContain(document.documentElement.dataset['theme']);
  });

  it('carrega a escolha da conta e guarda no aparelho', async () => {
    const service = TestBed.inject(ThemeService);
    const loading = service.load();
    http.expectOne('/api/users/me/appearance').flush({
      data: { mode: ThemeMode.FIXED, lightTheme: 'light', darkTheme: 'dark', fixedTheme: 'nord' },
    });
    await loading;
    flushEffects();

    expect(document.documentElement.dataset['theme']).toBe('nord');
    expect(JSON.parse(localStorage.getItem(APPEARANCE_STORAGE_KEY)!).fixedTheme).toBe('nord');
  });

  it('tema desconhecido vindo do servidor cai no padrão', async () => {
    const service = TestBed.inject(ThemeService);
    const loading = service.load();
    http.expectOne('/api/users/me/appearance').flush({
      data: { mode: ThemeMode.FIXED, lightTheme: 'x', darkTheme: 'y', fixedTheme: 'z' },
    });
    await loading;
    expect(service.appearance()).toEqual({ ...DEFAULT_APPEARANCE, mode: ThemeMode.FIXED });
  });

  it('se salvar falhar, volta ao tema anterior', async () => {
    const service = TestBed.inject(ThemeService);
    const saving = service.save({
      ...DEFAULT_APPEARANCE,
      mode: ThemeMode.FIXED,
      fixedTheme: 'coffee',
    });
    expect(service.activeTheme()).toBe('coffee');

    http
      .expectOne({ method: 'PUT', url: '/api/users/me/appearance' })
      .flush({ error: 'VALIDATION_FAILED', message: 'x' }, { status: 400, statusText: 'Bad' });

    await expect(saving).rejects.toBeTruthy();
    expect(service.appearance()).toEqual(DEFAULT_APPEARANCE);
  });
});
