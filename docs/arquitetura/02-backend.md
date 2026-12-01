# 02 — Back-end (NestJS 12)

> Vigente · 2026-11-16 · atualizado em 2026-12-01 · Baseado no padrão do [`base-saas`](../referencia-base-saas.md), com as correções e ajustes decididos.
> Diagramas: [classes](diagramas/classes-backend.md) · [sequência](diagramas/sequencia/README.md)

## 0. Versão

**NestJS 12** (lançado em ago/2026), com o código da API em **ESM**:
- `"type": "module"` e `module: nodenext`. Imports relativos usam a extensão `.js` (`'./app.module.js'`), mesmo nos arquivos `.ts`.
- `__dirname` vira `import.meta.dirname`; não existe `require`.
- Testes com **Vitest**. O plugin `unplugin-swc` emite os metadados de decorators que a injeção de dependência do Nest usa.
- O `nest new` do 12 gera o projeto com **oxlint**; aqui não há linter (só Prettier), como decidido na especificação.
- Validação continua com `class-validator` (`ValidationPipe`). O Nest 12 também aceita Standard Schema (Zod etc.), que não usamos.
- **Entrada**: `src/bootstrap.ts` (e não `main.ts`), por causa do empacotamento da Vercel. Detalhes em [01, seção 8](01-monorepo.md#8-deploy-na-vercel).

## 1. Princípios

1. **Orientação a objetos ao máximo**: contratos em classes abstratas, implementações concretas, modelos de domínio como classes imutáveis, value objects para conceitos com regra (dinheiro, mês de referência).
2. **Dependa de contratos, não de implementações**: toda injeção usa a classe abstrata como token.
3. **Camadas com responsabilidade única**: controller (HTTP) → service (regra) → repository (dados).
4. **Erros como tipos**: cada falha de negócio é uma exceção de domínio com código próprio.
5. **Testável por construção**: qualquer service pode ser testado com repositórios falsos que estendem o contrato.

## 2. Estrutura de pastas

```
backend/src/
├─ bootstrap.ts                 # entrada da API (não renomear para main.ts: ver 01, seção 8)
├─ configure-app.ts             # prefixo /api, Helmet, cookies, Cache-Control: no-store (usado também pelos testes e2e)
├─ app.module.ts
├─ common/                      # infraestrutura transversal
│  ├─ config/                   # classe de variáveis de ambiente + validação
│  ├─ exceptions/
│  │  └─ domain/
│  │     ├─ domain.exception.ts
│  │     └─ implementations/<nome>/<nome>.exception.ts
│  ├─ filters/all-exceptions.filter.ts
│  ├─ interceptors/{logging,response}/...
│  ├─ models/                   # ApiResponse, ApiErrorResponse, PaginatedResponse
│  └─ i18n/error-messages.ts    # chaves → mensagens em pt-BR
├─ database/
│  ├─ clients/{i.database.client.ts, implementations/}
│  ├─ exceptions/database.exception.ts
│  ├─ enums/postgres-error-code.enum.ts
│  ├─ types.ts                  # GERADO (supabase gen types) — não editar
│  └─ database.module.ts
├─ storage/                     # Supabase Storage (comprovantes)
├─ email/                       # Mailgun / Resend
├─ clock/                       # IClock: data/hora atual (testável)
├─ ids/                         # IIdGenerator: UUID v7 (testável)
├─ crypto/                      # hash de senha e de token
├─ auth/
├─ users/
├─ institutions/                # fase 1: um módulo por domínio da especificação
├─ accounts/
├─ categories/                  # categorias e subcategorias
├─ transactions/                # transações, itens e a AllowancePrivacyPolicy
├─ transfers/
├─ attachments/
├─ dashboard/
└─ …
```

### 2.1 Anatomia de um módulo de domínio

```
src/<domain>/
├─ <domain>.module.ts
├─ controllers/
│  ├─ i.<domain>.controller.ts
│  └─ implementations/<domain>.controller.ts
├─ services/
│  ├─ i.<domain>.service.ts
│  └─ implementations/
│     ├─ <domain>.service.ts
│     └─ <domain>.service.spec.ts
├─ repositories/
│  ├─ i.<domain>.repository.ts
│  └─ implementations/<domain>.repository.ts
├─ mappers/<domain>.mapper.ts   # Row (banco) ⇄ modelo de domínio
├─ policies/                    # regras de autorização/visibilidade (quando houver)
├─ dtos/<operation>/<operation>.dto.ts
├─ exceptions/<name>/<name>.exception.ts
├─ guards/<name>/<name>.guard.ts
└─ decorators/<name>/<name>.decorator.ts
```

Diferenças em relação ao `base-saas`:
- **`mappers/`** separa a conversão `Row` ⇄ modelo, que no `base-saas` ficava como método privado do repositório. Isso permite testar a conversão isolada e reutilizá-la.
- **`policies/`** concentra regras de visibilidade, como a privacidade da mesada.
- **`clock/` e `ids/`** substituem o `HelpersService` genérico. Cada contrato tem uma responsabilidade só, e os testes controlam data e IDs.
- Testes unitários ficam **ao lado da implementação** (`*.spec.ts`).

## 3. Convenções de nomes

| Elemento | Convenção | Exemplo |
|---|---|---|
| Arquivos | `kebab-case.<papel>.ts` | `split-share.mapper.ts` |
| Contrato | arquivo `i.<nome>.<papel>.ts`, classe `I<Nome><Papel>` | `i.accounts.service.ts` → `IAccountsService` |
| Implementação | pasta `implementations/`, classe sem prefixo | `AccountsService` |
| DTO de entrada | `<Operação><Origem>DTO`, origem = `Body`, `Params` ou `Query` | `CreateBodyDTO`, `ListQueryDTO` |
| Interface de DTO (shared) | `<Operação><Origem>`, reexportada com o domínio | `CreateAccountBody` |
| Exceção | `<Motivo>Exception` | `AllowanceExceededException` |
| Rotas | plural, `kebab-case`, sem verbos | `GET /api/accounts/:id`, `POST /api/transactions/:id/split-shares` |
| Tabelas/colunas | inglês, `snake_case`, tabelas no plural | `transaction_items.amount_cents` |
| Propriedades TS | `camelCase` | `amountCents` |

## 4. Camadas

### 4.1 Controller
- Só HTTP: rota, verbo, status, decorators de validação e extração do usuário.
- Recebe DTOs validados e devolve **modelos do `shared`** (ou `PaginatedResponse<T>`).
- **Nunca** acessa repositório nem contém regra de negócio.
- Implementa o contrato `I<Domain>Controller`, como no `base-saas`.

### 4.2 Service
- Regra de negócio e orquestração.
- Recebe o **`RequestContext`** (usuário autenticado) quando a operação depende de quem pede.
- Converte ausência (`null` do repositório) em `EntityNotFoundException`.
- Pode chamar **outros services pelos contratos**, nunca repositórios de outros domínios.
- Aplica **policies** (ex.: `AllowancePrivacyPolicy`) antes de devolver dados.

### 4.3 Repository
- Única camada que fala com o Supabase.
- Monta `Insert`/`Update` tipados com `Database['public']['Tables'][...]`.
- Preenche as colunas de auditoria (`created_by`, `updated_by`, `created_at`, `updated_at`) a partir do `RequestContext`, com `IClock` e `IIdGenerator`.
- **Sempre** verifica `result.error`. Erros conhecidos do Postgres (unique, FK, chaves `P0001` das funções) viram exceções de domínio; o resto vira `DatabaseException`. Tabela de conversão em [04, 8.1](04-banco-de-dados.md#81-erros-do-postgres--exceções-de-domínio).
- Atualizações usam `updated_at` como versão (*optimistic locking*): nenhuma linha afetada vira `ConcurrentModificationException` (409). Ver [04, 4.6](04-banco-de-dados.md#46-concorrência-entre-os-dois-usuários).
- Devolve modelos de domínio (via mapper) ou `null`. Nunca lança "não encontrado".
- **Nunca faz `DELETE`** em tabelas com histórico; usa `archived_at`.

### 4.4 Operações atômicas (várias tabelas)
O `supabase-js` não tem transações entre várias chamadas. Escritas que precisam ser atômicas (ex.: transação + itens + rateio; reembolso + vínculos) são feitas por **funções SQL (`plpgsql`) versionadas nas migrations**, chamadas com `databaseClient.rpc('<function>', params)`. Regras:
- A função só garante a atomicidade e a integridade. A regra de negócio continua no service.
- Nome em inglês, `snake_case`, verbo no início: `create_transaction_with_items`.
- Os tipos dos parâmetros e do retorno vêm do `types.ts` gerado.

## 5. Modelos, DTOs e value objects (`@financeiro/shared`)

```
packages/shared/src/<domain>/
├─ models/<entity>.model.ts     # classe imutável (public readonly, construtor)
├─ dtos/<operation>.dto.ts      # interfaces de entrada (Body/Params/Query)
├─ enums/<name>.enum.ts
└─ index.ts
```

- **Tipos derivados do modelo** nos DTOs: `name: Account['name']`, como no `base-saas`.
- **Senha em texto puro** tem tipo próprio (`password: string`). Não reaproveitar `User['hashedPassword']`, como acontecia no `base-saas`.
- **`Money`** (value object): guarda **centavos inteiros** e oferece `add`, `subtract`, `splitEvenly(n)` (com o centavo restante para a primeira parte), `isNegative` e `format()` (pt-BR). Nenhum cálculo de dinheiro usa `number` solto.
- **`ReferenceMonth`**: ano e mês de competência, com `next()`, `previous()`, `toDate()` (primeiro dia) e `fromDate()`.
- Variantes "seguras" para exposição quando há campo sensível (ex.: `SafeUser`).

Os DTOs do back implementam as interfaces do shared e adicionam `class-validator`:

```ts
export class CreateBodyDTO implements CreateAccountBody {
  @IsNotEmpty()
  @IsString()
  public nickname: Account['nickname'];

  @IsEnum(AccountType)
  public type: Account['type'];
}
```

## 6. Erros

- `DomainException` abstrata com `code` (enum `DomainExceptionCode` no shared), `messageKey`, `messageArgs` e `details`.
- Uma classe por motivo, dentro do módulo que a lança (`accounts/exceptions/...`). As genéricas ficam em `common/exceptions/domain/implementations/`.
- `AllExceptionsFilter` global:
  - mapeia código → status HTTP (tabela no próprio filtro);
  - traduz `messageKey` → mensagem **em pt-BR** (`common/i18n/error-messages.ts`);
  - `4xx` → `warn`; `5xx` → `error` com stack;
  - **nunca** expõe a mensagem interna de erros inesperados.
- Formato de erro: `{ error, message, details?, timestamp }`.

## 7. Respostas

- Sucesso: `{ data, timestamp }` (`ResponseInterceptor`). Arquivos (`StreamableFile`) passam direto.
- Listas paginadas: `PaginatedResponse<T>` (`items`, `total`, `page`, `limit`, `totalPages`).
- Datas em ISO 8601. Dinheiro sempre em **centavos inteiros** (`amountCents`).

## 8. Autenticação e contexto da requisição

Modelo do `base-saas`, com as correções:

- `JwtGuard` global (`APP_GUARD`). Rotas abertas usam `@Public()`; os jobs usam `@CronJob()` (guard próprio com `CRON_SECRET`).
- `@CurrentUser()` injeta o `RequestContext` (`userId`) no controller, que o repassa ao service.
- **Refresh token**:
  - um valor aleatório é enviado ao cliente;
  - só o **hash SHA-256** é gravado;
  - cada uso **revoga** o token e emite um novo (rotação).

  Isso corrige o bug do `base-saas`, em que o hash era enviado e gravado sem novo hash.
- **Transporte dos tokens** (decidido em 2026-11-16):
  - o **access token** vai no corpo da resposta e volta no header `Authorization: Bearer`. O front o guarda **só na memória**;
  - o **refresh token** vai num cookie `refresh_token` com `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/api/auth` e `Max-Age` igual à expiração. Ele nunca aparece no corpo;
  - a classe `RefreshTokenCookie` (`auth/`) concentra a leitura, a gravação e a limpeza do cookie. O controller usa `@Res({ passthrough: true })`, e o `cookie-parser` é registrado no `configure-app.ts`;
  - **CSRF**: `SameSite=Strict` e o `ClientHeaderGuard` nas rotas `refresh` e `logout`, que exige o cabeçalho `X-Requested-With: XMLHttpRequest` (um formulário de outro site não consegue enviá-lo);
  - o `AuthService` devolve `IssuedSession` (access token, refresh token, expiração e usuário), e o controller separa o que vai para o corpo e o que vai para o cookie.
- **Redefinição de senha**:
  - a resposta é sempre `204`, mesmo para e-mail inexistente;
  - exceção própria para token inválido (`InvalidPasswordResetTokenException`);
  - todas as sessões são revogadas ao trocar a senha.
- **Senhas**: bcrypt sobre `HMAC-SHA256(pepper, senha)`, no `IPasswordHasher` (`crypto/`). O HMAC aplica o pepper e entrega sempre 44 caracteres, evitando o corte silencioso do bcrypt em 72 bytes. Custo 14 em produção (a configuração recusa menos), 4 em desenvolvimento. Senha entre 12 e 128 caracteres.
- **Limite de tentativas** (`LoginAttemptLimiter`): no máximo 5 falhas por e-mail e 20 por IP a cada 15 minutos; um login bem-sucedido zera a contagem do e-mail. As tentativas ficam na tabela `login_attempts` (e não em memória, porque cada função da Vercel tem a própria memória), que também serve de histórico de acessos.
- **Reuso de refresh token**: apresentar um token já usado indica roubo, então **todas** as sessões do usuário são revogadas. O front evita falsos positivos entre abas com a Web Locks API ([03, 6.2](03-frontend.md#62-interceptores-funções-como-o-angular-recomenda)).
- **Link de redefinição**: `APP_URL/reset-password#token=...`. O token vai no fragmento (`#`), que o navegador nunca envia a servidores nem a outros sites.
- **E-mail**: `IEmailService`, escolhido por `EMAIL_PROVIDER`:
  - `ResendEmailService` (produção): domínio `financeiro.familiajd.com.br` verificado no Resend (DKIM em `resend._domainkey.financeiro`, SPF/MX de retorno em `send.financeiro`, DMARC no domínio raiz). Entrega para qualquer endereço.
  - `MailgunEmailService`: API HTTP do Mailgun, sem SDK. Foi a solução enquanto não havia domínio: o **domínio sandbox** só entrega para os "destinatários autorizados" do painel (até 5).
  - `DisabledEmailService`: produção sem envio; o link não vai para o log.
  - `LogEmailService` (desenvolvimento e testes): só mostra o link no terminal; proibido em produção.
  - O texto das mensagens fica em `email/messages/`, igual para todos os provedores.
- **Cadastro dos usuários**: `npm run user:create -w backend`, que pede nome, e-mail e senha (sem eco) no terminal.

## 9. Privacidade da mesada (policy)

`AllowancePrivacyPolicy`, usada pelos services de transações, relatórios, busca, exportação e auditoria. A regra: se o viewer não é o dono da conta, itens em subcategorias `is_private` são removidos e entram só no total mensal de mesada do dono. Fica numa classe única, testada isoladamente, para nenhum endpoint "esquecer" a regra.

Métodos (fase 1):
- `isVisible(transaction, viewerId)`: conta do casal, conta do viewer ou pelo menos um item não privado.
- `redact(transaction, viewerId)`: remove itens privados de outro dono, recalcula o valor exibido e esconde os anexos se havia item privado.
- `summarize(monthTotals, viewerId)`: junta as linhas privadas de outro dono numa linha "Mesada — {nome}" por mês.

Nas listas paginadas, o filtro de linhas também existe na função SQL `list_transactions` (a paginação precisa dele). Um teste de integração roda os mesmos cenários contra a função e contra o policy ([sequência](diagramas/sequencia/tx-listar-com-privacidade.md)).

**Permissão de escrita** (G1) é outra regra, no `TransactionWritePolicy`: conta com dono → só o dono; conta do casal → os dois; transferências → os dois.

## 10. Configuração

- `@nestjs/config` global com uma classe `EnvironmentVariables` validada por `class-validator` na inicialização. Se faltar ou estiver inválida alguma variável, a API não sobe.
- Acesso sempre via `ConfigService.getOrThrow<T>()`. Nada de `process.env` espalhado.

## 11. Logging

- `Logger` do Nest com o nome da classe.
- `LoggingInterceptor`: método, rota, status e duração.
- Os logs aparecem no painel da Vercel. **Nunca** registrar corpo de requisição, senhas, tokens ou descrições de itens privados.

## 12. TypeScript

- `strict: true` completo (inclui `noImplicitAny` e `strictPropertyInitialization`). Propriedades de DTO usam `!` (definite assignment), porque são preenchidas pelo `ValidationPipe`.
- Modificadores de acesso explícitos em tudo; `readonly` sempre que possível.
- Dependências atribuídas no corpo do construtor, como no `base-saas`.
- `import type` para importações só de tipo; imports relativos, organizados automaticamente pelo editor.

## 13. Testes (Vitest)

| Tipo | Alvo | Como |
|---|---|---|
| Unitário | services, policies, mappers, value objects | repositórios falsos que **estendem o contrato** (`class FakeAccountsRepository extends IAccountsRepository`) e relógio/IDs controlados |
| Funções SQL e regras do banco | grants, RLS, auditoria, funções RPC | pgTAP (`npm run db:test`) |
| E2E da API | fluxos críticos (auth, transações) | `@nestjs/testing` + `supertest`, **contra o Supabase local** (`npm run test:e2e -w backend`) |

- Dois projetos no Vitest: `unit` (`src/**/*.spec.ts`, sem banco) e `e2e` (`test/**/*.e2e-spec.ts`, lê o `backend/.env`).
- Os unitários rodam no `pre-push` e no CI. Os e2e e o pgTAP precisam do Docker e rodam no CI (`db-check.yml`).
- Os fakes ficam em `src/testing/` (fora do build) e estendem os contratos.
- Testes do banco não podem depender de dados de outros testes: filtram pelos próprios IDs.
- Cobertura mínima não é meta. A regra é que **toda regra de negócio tenha teste**: arredondamento do rateio, privacidade, competência, rendimento etc.

## 14. Correções em relação ao `base-saas`

| Problema no `base-saas` | Como fica aqui |
|---|---|
| Refresh token hasheado duas vezes | Valor aleatório para o cliente, hash no banco (seção 8) |
| Reset de senha revela e-mails cadastrados | Resposta sempre `204` |
| Exceção errada no reset | `InvalidPasswordResetTokenException` |
| Erros do Supabase ignorados | Repositório sempre checa `result.error` |
| `strict` parcial | `strict` completo |
| `HelpersService` genérico | `IClock`, `IIdGenerator`, `IPasswordHasher` separados |
| `grant` amplo para `anon`/`authenticated` | Migrations revogam os grants; só `service_role` acessa |
