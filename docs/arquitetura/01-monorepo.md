# 01 — Monorepo

> Vigente · 2026-11-16 · atualizado em 2026-12-01

## 1. Estrutura

```
financeiro/
├─ backend/                     # NestJS (API)
│  ├─ src/
│  ├─ .env.example
│  ├─ nest-cli.json
│  ├─ package.json
│  ├─ tsconfig.json
│  ├─ tsconfig.build.json
│  └─ vitest.config.ts
├─ frontend/                    # Angular (SPA)
│  ├─ src/
│  ├─ angular.json
│  ├─ package.json
│  └─ tsconfig*.json
├─ packages/
│  └─ shared/                   # @financeiro/shared — contratos compartilhados
│     ├─ src/
│     ├─ package.json
│     └─ tsconfig.json
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/               # schema versionado
│  ├─ tests/                    # testes pgTAP
│  └─ seed.sql
├─ scripts/
│  ├─ backup/                   # backup e restauração (dump do Storage, manifesto, cifra age)
│  ├─ generate-daisy-themes.mjs # usado pelo `themes:generate`
│  └─ generate-db-types.mjs     # usado pelo `db:types`
├─ docs/
├─ .github/workflows/
├─ .husky/
├─ .editorconfig
├─ .gitattributes
├─ .gitignore
├─ .nvmrc                       # versão do Node (24)
├─ .prettierrc
├─ .prettierignore
├─ .secretlintrc.json
├─ .secretlintignore
├─ package.json                 # raiz: workspaces e scripts
└─ vercel.json                  # serviços (frontend + backend) e cron
```

Mesma organização do `base-saas`: `backend`, `frontend` e `packages/*` como **npm workspaces**. A pasta `supabase/` fica na raiz porque o banco não pertence só ao back-end (o CI, os backups e os tipos gerados dependem dela).

## 2. Workspaces

| Workspace | Nome do pacote | Responsabilidade |
|---|---|---|
| `backend` | `backend` | API REST, regras de negócio, acesso ao banco, jobs |
| `frontend` | `frontend` | Interface (SPA Angular) |
| `packages/shared` | `@financeiro/shared` | **Modelos de domínio** (classes imutáveis), **interfaces de DTO**, **enums** e **value objects** (`Money`, `ReferenceMonth`) usados pelos dois lados |

Regras do `shared`:
- **Sem dependências de runtime** (nada de Nest, Angular, class-validator ou Supabase). Só TypeScript.
- Não contém regra que dependa de I/O. Value objects e cálculos puros (ex.: rateio com arredondamento) podem morar aqui, para front e back usarem a mesma regra.
- É compilado com `tsc` para `dist/` e consumido pelos outros workspaces como dependência `"@financeiro/shared": "*"`.
- **ESM** (`"type": "module"`, `module: nodenext`), validado na fase 0: o Nest 12 é ESM e o builder do Angular consome o mesmo `dist/`. Imports relativos levam a extensão `.js` (`'./money.js'`).

## 3. Ferramentas e versões

| Ferramenta | Uso | Onde fica |
|---|---|---|
| Node 24 (`.nvmrc`) | Runtime local, CI e Vercel | raiz |
| npm (workspaces) | Gerenciador de pacotes | raiz |
| TypeScript **6.0.x** | Linguagem, **`strict` completo** em todos os workspaces. O Angular 22 exige `>=6.0 <6.1`, por isso o TypeScript 7 fica para depois | cada workspace |
| NestJS **12** (ESM) | Back-end | `backend` |
| Angular **22** | Front-end | `frontend` |
| Tailwind CSS 4 + DaisyUI 5 | Estilos e temas | `frontend` |
| lucide (`@lucide/angular`) | Ícones | `frontend` |
| IBM Plex Sans e Mono (`@fontsource`) | Fontes | `frontend` |
| Vitest | Testes unitários (back e front) | cada workspace |
| Prettier | Formatação (config única na raiz) | raiz |
| Secretlint | Detecção de segredos | raiz |
| Husky | Git hooks | raiz |
| Supabase CLI 3 (Postgres 17 local) | Banco local, migrations, tipos, dump | **devDependency da raiz** |
| Vercel CLI | Deploy e ambiente local | global |

### 3.1 Prettier (raiz)

```json
{
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100,
  "overrides": [{ "files": "*.html", "options": { "parser": "angular" } }]
}
```

`.prettierignore`: `dist/`, `coverage/`, `backend/src/database/types.ts` (gerado), `supabase/.temp/`, `package-lock.json` e **`*.md`**. A documentação fica de fora porque o Prettier alinharia todas as tabelas com espaços, o que atrapalha a edição à mão.

### 3.2 Secretlint

- Regra recomendada (`@secretlint/secretlint-rule-preset-recommend`, embutida no Secretlint 14), que cobre chaves de AWS, GCP, GitHub, npm, Slack, chaves privadas, URLs com senha etc.
- Regra extra com padrões próprios: chaves do Supabase (`sb_secret_`), Resend (`re_`) e JWT longos.
- `.secretlintignore`: `package-lock.json`, `dist/`, `backend/src/database/types.ts`.

## 4. Scripts da raiz

| Script | O que faz |
|---|---|
| `dev` | Compila o `shared` e sobe back e front em paralelo (`concurrently`) |
| `dev:backend` / `dev:frontend` | Sobe só um lado |
| `build` | `shared` → `backend` → `frontend` |
| `build:shared` | Compila o `shared` |
| `test` | Vitest (unitários) no shared, no back e no front |
| `test:e2e -w backend` | Testes e2e da API contra o Supabase local |
| `user:create -w backend` | Cadastra um usuário pelo terminal |
| `format` / `format:check` | Prettier escrevendo / só verificando |
| `secrets:check` | Secretlint no repositório inteiro |
| `db:start` / `db:stop` | Supabase local |
| `db:reset` | Recria o banco local a partir das migrations + seed (dois usuários de teste: `davi@example.com` e `josy@example.com`, senha `senha-local-123`; ver [04, seção 9](04-banco-de-dados.md#9-dados-iniciais)) |
| `db:new -- <nome>` | Cria uma migration vazia (`supabase migration new`); o SQL é escrito à mão ([04](04-banco-de-dados.md#3-migrations)) |
| `db:test` | Testes pgTAP do banco (`supabase test db`) |
| `db:types` | Gera `backend/src/database/types.ts` (`scripts/generate-db-types.mjs`: formata com o Prettier e só sobrescreve se a geração der certo) |
| `themes:generate` | Gera `packages/shared/src/appearance/daisy-themes.ts` com os temas do DaisyUI instalado (rodar depois de atualizar o `daisyui`; um teste do shared avisa se esquecer) |

## 5. Git hooks (Husky)

| Hook | Comandos |
|---|---|
| `pre-commit` | Prettier `--check` e Secretlint **apenas nos arquivos staged** (via `lint-staged`) |
| `pre-push` | `npm run format:check`, `npm run secrets:check`, `npm test` |

## 6. Fluxo de trabalho no Git

- `main` sempre implantável: todo merge nela vai para produção.
- Trabalho em branches curtas (`feat/...`, `fix/...`, `docs/...`) com **pull request para a `main`**, para o CI validar antes do deploy.
- Mensagens no padrão **Conventional Commits**, em português (`feat: adiciona cadastro de contas`).
- Proteção da `main` no GitHub: exige CI verde para fazer merge.
- As actions são fixadas pelo **SHA do commit** (com a versão num comentário), para uma tag movida não trocar o código executado no CI.

## 7. CI/CD (GitHub Actions)

| Workflow | Gatilho | Passos |
|---|---|---|
| `ci.yml` (**pronto**) | PR e push na `main` | install → `format:check` → `secrets:check` → build do `shared` → testes (back e front) → build (back e front) |
| `db-check.yml` (**pronto**) | PR e push na `main` | `supabase start` → `db reset` (valida migrations e seed) → `supabase test db` (pgTAP) → testes e2e da API → gera tipos e **falha se `types.ts` divergir** |
| `deploy.yml` (**pronto**) | push na `main` e manual | `supabase db push` em produção → deploy na Vercel (`vercel deploy --prod` com token) |
| `backup.yml` (**pronto**) | agendado (diário, 06:00 UTC) e manual | dump do banco + arquivos do Storage + manifesto → cifra com `age` → release no repositório privado de backups ([04, seção 13](04-banco-de-dados.md#13-backup-e-restauração)) |
| `backup-restore-test.yml` (**pronto**) | agendado (dia 2 de cada mês) e manual | restaura o último backup (migrations + dados) num Supabase local no runner, confere com o manifesto e roda o pgTAP no banco restaurado |

**Ordem do deploy:** primeiro as migrations e depois o código. Por isso as migrations precisam ser **compatíveis com a versão anterior do código** (ex.: adicionar coluna nula antes de passar a exigi-la).

A integração automática Git → Vercel fica **desligada**; o deploy acontece só pelo `deploy.yml`, depois das migrations.

## 8. Deploy na Vercel

Um **único projeto Vercel** (`financeiro`, plano Hobby) com dois **Services**, no mesmo domínio **`financeiro.familiajd.com.br`** (CNAME no DNS do Registro.br apontando para a Vercel; o endereço `*.vercel.app` redireciona para ele) e com as funções em **São Paulo (`gru1`)**. Configuração real em [`vercel.json`](../../vercel.json). Validado na fase 0:

- **Services está disponível no Hobby** (em beta em todos os planos).
- **Cada service é instalado e construído a partir da raiz**, por causa dos npm workspaces (`installCommand: "cd .. && npm ci --include=dev"`). O `--include=dev` é necessário porque a Vercel instala em modo de produção, sem as ferramentas de build.
- **Front-end**: framework `angular`, saída `dist/frontend/browser`. As rotas do Angular (`/login` etc.) funcionam sem configuração extra.
- **Back-end** (o ponto mais delicado):
  - A Vercel detecta sozinha um `src/main.ts` e o empacota de um jeito que **perde o `"type": "module"`**: os `.js` gerados são carregados como CommonJS e quebram (o Nest 12 é ESM, e o carregador da Vercel não suporta `require(esm)`).
  - Por isso a entrada do Nest se chama **`src/bootstrap.ts`** (fora da lista de nomes que a Vercel detecta) e o build gera, com esbuild, **um único `dist/vercel/server.mjs`** a partir da saída do `tsc` (que já tem os metadados de decorators). A entrada na Vercel é **`backend/server.mjs`**, que só importa esse bundle. Arquivos `.mjs` são sempre ESM.
  - **Não renomeie `bootstrap.ts` para `main.ts`**: o deploy volta a quebrar.
- **Região**: definida nas configurações do projeto (`functionDefaultRegions: ["gru1"]`); o `regions` do `vercel.json` sozinho não vale para Services.
- **Node 24.x**: `engines` nos `package.json` e configuração do projeto.
- **`.vercelignore`**: impede o envio de `.env` e de artefatos locais quando o deploy sai da CLI.
- **Cabeçalhos de segurança** do front (HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) no `vercel.json`. A CSP entra depois, testada com o Angular.
- **Cron**: no Hobby, no máximo **uma execução por dia** por job (precisão de ±59 min). Os jobs ficam em `/api/jobs/*`, protegidos por `CRON_SECRET` (`CronSecretGuard`). Há um só: `daily-planning` às 10h UTC (7h em São Paulo). O `open-finance-sync` da fase 2 saiu na virada para o manual (2026-11-30).
- **Deploy só pelo GitHub Actions** (`deploy.yml`): o projeto não tem integração Git na Vercel.

## 9. Variáveis de ambiente

| Variável | Onde | Uso |
|---|---|---|
| `NODE_ENV` | back | `development` / `production` |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | back | Acesso ao banco e ao Storage |
| `PASSWORD_PEPPER`, `BCRYPT_COST` | back | Pepper (mín. 32 caracteres) e custo do bcrypt (14 em produção) |
| `JWT_SECRET`, `ACCESS_TOKEN_TTL_SECONDS` | back | Access token (padrão: 15 minutos) |
| `REFRESH_TOKEN_TTL_DAYS`, `PASSWORD_RESET_TTL_MINUTES` | back | Validade do refresh token (30 dias) e do link de redefinição (60 minutos) |
| `EMAIL_PROVIDER`, `EMAIL_FROM` | back | E-mails: `log` em desenvolvimento; `resend`, `mailgun` ou `disabled` em produção (hoje `resend`) |
| `MAILGUN_API_KEY`, `MAILGUN_DOMAIN`, `MAILGUN_API_URL` | back | Mailgun: chave da API, domínio de envio e região (padrão EUA) |
| `RESEND_API_KEY` | back | Resend: chave só de envio, restrita ao domínio `financeiro.familiajd.com.br` |
| `APP_URL` | back | Links nos e-mails |
| `CRON_SECRET` | back | Segredo (mín. 32 caracteres) que o cron da Vercel manda em `Authorization: Bearer` para `GET /api/jobs/daily-planning`. Sem ele, a rota responde 401 |

- Local: `backend/.env` (ignorado pelo Git), a partir do `backend/.env.example` (versionado, sem valores).
- Produção: variáveis do projeto na Vercel. Segredos do CI: *secrets* do GitHub.
- Validação **na inicialização**: uma classe de configuração com `class-validator` derruba a API se faltar ou estiver inválida alguma variável.

### 9.1 Onde ficam os valores de produção

| Onde | O quê |
|---|---|
| Vercel (projeto `financeiro`, ambiente Production) | `NODE_ENV`, `SUPABASE_URL`, `APP_URL`, `EMAIL_PROVIDER`, `EMAIL_FROM`, `BCRYPT_COST` e os segredos `SUPABASE_SECRET_KEY`, `PASSWORD_PEPPER`, `JWT_SECRET`, `RESEND_API_KEY`, `CRON_SECRET` |
| GitHub (variáveis do repositório) | `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `SUPABASE_PROJECT_REF`, `APP_URL` |
| GitHub (variáveis do repositório, backup) | `BACKUP_REPO`, `BACKUP_AGE_RECIPIENT` (chave pública) |
| GitHub (segredos do ambiente `production`) | `VERCEL_TOKEN`, `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`, `SUPABASE_SECRET_KEY` (backup do Storage), `BACKUP_REPO_TOKEN`, `BACKUP_AGE_IDENTITY` (chave privada, só no teste de restauração) |

Os segredos são cadastrados pelo Davi; nenhum deles passa pelo chat nem fica em arquivo.
