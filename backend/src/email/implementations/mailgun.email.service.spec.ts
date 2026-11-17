import type { SafeUser } from '@financeiro/shared';
import type { ConfigService } from '@nestjs/config';
import type { EnvironmentVariables } from '../../common/config/environment-variables.js';
import { MailgunEmailService } from './mailgun.email.service.js';

const values = {
  MAILGUN_API_URL: 'https://api.mailgun.net/',
  MAILGUN_DOMAIN: 'sandbox123.mailgun.org',
  MAILGUN_API_KEY: 'chave-de-teste',
  EMAIL_FROM: 'Financeiro <postmaster@sandbox123.mailgun.org>',
} as const;
const config = {
  getOrThrow: (key: keyof typeof values) => values[key],
} as unknown as ConfigService<EnvironmentVariables, true>;

const user = { id: 'u1', name: 'Josy', email: 'josy@example.com' } as SafeUser;

describe('MailgunEmailService', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('envia o formulário para o domínio, com autenticação básica', async () => {
    fetchMock.mockResolvedValue(new Response('{"id":"x"}', { status: 200 }));

    await new MailgunEmailService(config).sendPasswordReset(user, 'https://app/#token=abc');

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.mailgun.net/v3/sandbox123.mailgun.org/messages');
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>)['Authorization']).toBe(
      `Basic ${Buffer.from('api:chave-de-teste').toString('base64')}`,
    );
    const body = init?.body as URLSearchParams;
    expect(body.get('from')).toBe(values.EMAIL_FROM);
    expect(body.get('to')).toBe('josy@example.com');
    expect(body.get('subject')).toContain('Redefinição de senha');
    expect(body.get('text')).toContain('https://app/#token=abc');
    expect(body.get('text')).toContain('Olá, Josy.');
  });

  it('lança erro com o status e a explicação do Mailgun quando o envio falha', async () => {
    fetchMock.mockResolvedValue(
      new Response('{"message":"recipient not authorized"}', { status: 403 }),
    );

    await expect(
      new MailgunEmailService(config).sendPasswordReset(user, 'https://app/#token=abc'),
    ).rejects.toThrow(/HTTP 403.*not authorized/);
  });
});
