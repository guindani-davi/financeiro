# 04 — Banco de dados

> Vigente · 2026-11-16 · atualizado em 2026-12-01 · Base: [especificação, seção 8](../especificacao.md#8-modelo-de-dados-visão-lógica) e [02 — Back-end](02-backend.md).
> Diagramas: [modelo de dados (ER)](diagramas/modelo-de-dados.md) · [backup e restauração](diagramas/sequencia/job-backup.md).
> Documentação do Supabase consultada em nov/2026 (fluxo local, schemas declarativos, segurança da Data API, backups).

## 1. Princípios

1. **O banco inteiro está no Git.** Toda mudança de estrutura, permissão, função ou trigger é uma migration. Ninguém altera produção pelo painel.
2. **O banco é a última linha de defesa.** O back-end valida tudo, mas o banco também garante a integridade: `NOT NULL`, `CHECK`, FKs, unicidade, permissões e auditoria. Um bug no back-end não pode gravar dado inválido.
3. **Só o back-end acessa.** Nenhuma tabela é exposta para `anon` ou `authenticated`. O `supabase-js` do back-end usa a chave secreta (`service_role`).
4. **Regra de negócio fica no back-end.** As funções SQL garantem atomicidade e integridade, nada além disso (ver [02 — Back-end, 4.4](02-backend.md#44-operações-atômicas-várias-tabelas)).

## 2. Estrutura da pasta `supabase/`

```
supabase/
├─ config.toml                 # stack local, bucket de Storage, seed
├─ migrations/                 # <timestamp>_<descricao>.sql — fonte da verdade
├─ tests/                      # testes pgTAP (supabase test db)
│  ├─ 001_security.test.sql
│  ├─ 002_audit.test.sql
│  └─ ...
└─ seed.sql                    # só para o ambiente local: os dois usuários de teste
```

Os tipos gerados ficam em `backend/src/database/types.ts` (ver [01 — Monorepo](01-monorepo.md)).

## 3. Migrations

### 3.1 Abordagem: migrations escritas à mão

O Supabase oferece dois caminhos: **schemas declarativos** (`supabase/schemas/*.sql` com o estado desejado, e o `db diff` gera a migration) ou **migrations imperativas** (`supabase migration new` e o SQL escrito à mão).

**Decisão: migrations escritas à mão.** O diff do Supabase (baseado no `migra`) não acompanha justamente o que este projeto mais usa:

| Não detectado pelo diff | Uso aqui |
|---|---|
| `grant`/`revoke` (e duplica grants de *default privileges*) | Todas as tabelas revogam acesso de `anon`/`authenticated` |
| `comment on` | Documentação das tabelas e colunas |
| `insert`/`update` (DML) | Dados de referência e correções de dados |
| `alter policy`, privilégios por coluna | — |

Com dois formatos (declarativo + migrations para as exceções), metade do schema ficaria fora do "estado desejado", e o ganho sumiria. A visão do estado atual vem do **[diagrama ER](diagramas/modelo-de-dados.md)** e dos **tipos gerados**.

### 3.2 Regras

- **Nome do arquivo**: `<timestamp>_<verbo>_<objeto>.sql`, em inglês. Ex.: `20261201120000_create_accounts.sql`, `20270110090000_add_due_day_to_commitments.sql`.
- **Uma migration por mudança lógica**: a tabela vem com índices, grants, comentários e trigger de auditoria no mesmo arquivo.
- **Migration aplicada não se edita.** Correção é uma nova migration.
- **Compatível com o código anterior** (o deploy aplica as migrations antes do código, ver [01 — Monorepo](01-monorepo.md)). Mudanças destrutivas vão em duas etapas (*expand/contract*):
  1. adicionar a coluna nova (nula) e passar o código a escrever nela;
  2. numa entrega seguinte, preencher os dados antigos, tornar `NOT NULL` e remover o que sobrou.
- **Nada de `drop table`/`drop column` com dados** sem backup recente confirmado e um item no PR explicando o motivo.
- **Produção só pelo CI** (`deploy.yml` → `supabase db push`). Nunca `db push` da máquina local.

### 3.3 Fluxo do dia a dia

| Passo | Comando (raiz) | O que faz |
|---|---|---|
| 1 | `npm run db:new -- create_accounts` | Cria `supabase/migrations/<timestamp>_create_accounts.sql` vazio |
| 2 | — | Escreve o SQL seguindo o modelo da seção 5 |
| 3 | `npm run db:reset` | Recria o banco local do zero: migrations + `seed.sql` |
| 4 | `npm run db:test` | Roda os testes pgTAP (`supabase test db`) |
| 5 | `npm run db:types` | `supabase gen types typescript --local --schema public > backend/src/database/types.ts` |
| 6 | — | Commit da migration, dos testes e do `types.ts` **juntos** |

> O script `db:diff` previsto no [01 — Monorepo](01-monorepo.md) sai da lista; entram `db:new` e `db:test`.

No PR, o `db-check.yml` repete os passos 3 a 5 e falha se o `types.ts` gerado for diferente do commitado.

## 4. Convenções de schema

### 4.1 Nomes

| Objeto | Padrão | Exemplo |
|---|---|---|
| Tabela | plural, `snake_case` | `transaction_items` |
| Coluna FK | `<entidade no singular>_id` | `account_id` |
| Chave primária | `<tabela>_pkey` (padrão do Postgres) | `accounts_pkey` |
| FK | `<tabela>_<coluna>_fkey` (padrão) | `accounts_owner_id_fkey` |
| Índice | `<tabela>_<colunas>_idx` | `transactions_account_id_transaction_date_idx` |
| Único | `<tabela>_<colunas>_key` | `subcategories_category_id_name_key` |
| Check | `<tabela>_<regra>_check` | `transactions_reference_month_first_day_check` |
| Enum | singular, `snake_case` | `account_type` |
| Função RPC | verbo + objeto | `create_transaction_with_items` |
| Função interna | schema `private` | `private.write_audit_log()` |

### 4.2 Tipos

| Dado | Tipo | Regra |
|---|---|---|
| Identificador | `uuid` | Gerado no back-end (UUID v7, ordenável). Exceção: `audit_logs.id`, `bigint generated always as identity` (gerado pelo trigger) |
| Dinheiro | `bigint` | Centavos, sufixo `_cents`. Nunca `numeric`/`float` |
| Taxa (juros, %) | `integer` | Em centésimos de ponto percentual (9,5% a.a. = 950). Ex.: `financing_contracts.annual_rate_bp`. Nunca `numeric`/`float` |
| Data de negócio | `date` | Já no fuso `America/Sao_Paulo` (o back-end converte) |
| Mês de competência | `date` | Sempre o dia 1. `CHECK (reference_month = date_trunc('month', reference_month)::date)` |
| Momento | `timestamptz` | Gravado em UTC. O fuso do banco continua UTC |
| Texto | `text` | Limites de tamanho com `CHECK (char_length(x) <= n)` em campos digitados pelo usuário |
| Conjunto fixo de valores | `enum` do Postgres | Gera união de strings no `types.ts`. Valor novo: `alter type ... add value` numa migration própria (o valor não pode ser usado na mesma transação) |
| Estrutura flexível | `jsonb` | Só onde a estrutura varia de verdade (`audit_logs.old_data`, `audit_logs.new_data`) |

### 4.3 Colunas obrigatórias

Toda tabela de negócio tem:

```sql
id          uuid        primary key,
created_at  timestamptz not null,
created_by  uuid        not null references public.users (id),
updated_at  timestamptz not null,
updated_by  uuid        not null references public.users (id)
```

- O back-end preenche as quatro colunas (com `IClock` e o `RequestContext`).
- Um trigger `before update` impede mudar `id`, `created_at` e `created_by` (seção 6.3).
- Exceções:
  - `users.created_by`/`updated_by` aceitam `NULL` para o cadastro inicial feito por script.
  - `institutions`, `categories` e `subcategories` também aceitam `NULL`, só nas linhas da carga inicial por migration (14.6).
  - Os jobs (geração de ocorrências, lembretes) gravam com o usuário dono do dado (ex.: quem alterou o compromisso por último), nunca com `NULL`.
  - `audit_logs` não tem colunas de auditoria (ele **é** a auditoria).

### 4.4 Arquivamento e unicidade

- Tabelas com histórico têm `archived_at timestamptz null`. Não existe `DELETE` nelas (o back-end não faz, e a seção 6.4 bloqueia no banco).
- A unicidade vale **só entre os ativos**, com índice único parcial. Assim é possível arquivar "Academia" e criar outra "Academia" depois:

  ```sql
  create unique index subcategories_category_id_name_key
    on public.subcategories (category_id, lower(name))
    where archived_at is null;
  ```

- FKs podem apontar para registros arquivados (o histórico continua válido).

### 4.5 Índices

- **Toda FK tem índice** (o Postgres não cria sozinho).
- Índices para os filtros comuns: `transactions (account_id, transaction_date desc)`, `transactions (reference_month)`.
- Índice novo só com consulta real que precise dele (verificado com `explain analyze`).

### 4.6 Concorrência entre os dois usuários

Os dois podem editar a mesma transação ao mesmo tempo. Para não sobrescrever a edição do outro sem perceber, as atualizações usam **`updated_at` como versão** (*optimistic locking*):

```sql
update public.transactions
   set description = $1, updated_at = $2, updated_by = $3
 where id = $4 and updated_at = $5;  -- valor que o front recebeu na leitura
```

Se nenhuma linha for afetada, o repositório lança `ConcurrentModificationException` (HTTP 409, "Este registro foi alterado por outra pessoa. Recarregue e tente de novo."). Isso entra em [02 — Back-end](02-backend.md) como exceção de domínio nova.

## 5. Modelo de migration

Exemplo completo de uma tabela, com tudo o que toda tabela precisa:

```sql
-- 20261201120000_create_accounts.sql

create type public.account_type as enum
  ('checking', 'credit_card', 'investment', 'benefit', 'financing');

create table public.accounts (
  id                     uuid        primary key,
  owner_id               uuid        references public.users (id),  -- null = conta do casal (ex.: financiamento)
  institution_id         uuid        not null references public.institutions (id),
  type                   public.account_type not null,
  nickname               text        not null check (char_length(nickname) between 1 and 60),
  opening_balance_cents  bigint      not null default 0,
  opening_balance_date   date        not null,
  archived_at            timestamptz,
  created_at             timestamptz not null,
  created_by             uuid        not null references public.users (id),
  updated_at             timestamptz not null,
  updated_by             uuid        not null references public.users (id)
);

comment on table public.accounts is 'Contas bancárias, cartões, investimentos, benefícios e financiamentos.';
comment on column public.accounts.opening_balance_cents is 'Saldo na data de abertura no app, em centavos.';

create index accounts_owner_id_idx       on public.accounts (owner_id);
create index accounts_institution_id_idx on public.accounts (institution_id);
create unique index accounts_owner_id_nickname_key
  on public.accounts (owner_id, lower(nickname)) nulls not distinct  -- "Conta Itaú" pode existir para cada dono
  where archived_at is null;

-- segurança (seção 7)
alter table public.accounts enable row level security;
revoke all on table public.accounts from public, anon, authenticated;
grant select, insert, update on table public.accounts to service_role;   -- sem delete

-- auditoria (seção 6)
select private.enable_auditing('public.accounts');
```

`private.enable_auditing(tabela, colunas_omitidas)` é um helper criado na primeira migration. Ele liga os triggers de auditoria e de proteção numa linha só, para nenhuma tabela ficar sem.

## 6. Auditoria

### 6.1 O que é gravado

| Tabela | Colunas de auditoria | Trigger de log (`audit_logs`) | Colunas omitidas do log |
|---|---|---|---|
| Tabelas de negócio | sim | sim | — |
| `users` | sim | sim | `hashed_password` |
| `refresh_tokens`, `password_reset_tokens` | sim | **não** (alto volume, dado sensível, sem valor de negócio) | — |
| `audit_logs` | não | não | — |
| `notifications`, `login_attempts` | **não** | não (são registros de sistema) | — |

### 6.2 Trigger de log

```sql
create function private.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  omitted text[] := coalesce(tg_argv::text[], '{}');
  old_row jsonb  := case when tg_op <> 'INSERT' then to_jsonb(old) - omitted end;
  new_row jsonb  := case when tg_op <> 'DELETE' then to_jsonb(new) - omitted end;
begin
  if tg_op = 'UPDATE' and old_row = new_row then
    return null;                                  -- nada relevante mudou
  end if;

  insert into public.audit_logs
    (table_name, record_id, operation, user_id, occurred_at, old_data, new_data)
  values (
    tg_table_name,
    coalesce(new_row, old_row) ->> 'id',
    lower(tg_op),
    coalesce(new_row ->> 'updated_by', old_row ->> 'updated_by')::uuid,
    now(),
    old_row,
    new_row
  );
  return null;
end;
$$;
```

- É um trigger `after insert or update or delete ... for each row`.
- O `user_id` vem do `updated_by` do próprio registro. Por isso o back-end **sempre** preenche `updated_by`, inclusive nos jobs.
- `audit_logs` só recebe `insert` e `select` (`grant` sem `update`/`delete`). Ninguém, nem o back-end, altera o log.

### 6.3 Proteção das colunas de criação

Um trigger `before update` (`private.protect_immutable_columns`) lança erro se `id`, `created_at` ou `created_by` mudarem. Isso evita que um `update` com o objeto inteiro reescreva a criação.

### 6.4 Bloqueio de `DELETE`

Em tabelas com histórico (as que têm `archived_at`), o `service_role` não recebe `grant delete`. Tabelas de composição apagáveis, como `transaction_items` e `split_shares` (recriadas na edição de uma transação dentro de uma função RPC), recebem `delete`, e o trigger registra o estado anterior no log.

### 6.5 Privacidade no log

O log guarda tudo, inclusive os gastos de mesada. Quem aplica a regra P2 é o back-end, na leitura (`AllowancePrivacyPolicy`): eventos de itens em subcategorias privadas de outro usuário não são devolvidos.

## 7. Segurança e permissões

O `supabase-js` fala com o banco pela **Data API (PostgREST)**, mesmo com a chave secreta. Por isso a Data API continua ligada e o controle é por **grants**:

| Medida | Como |
|---|---|
| Sem grants automáticos | Primeira migration revoga os *default privileges* do schema `public` para `anon`, `authenticated` e `service_role` (tabelas, funções e sequências), seguindo a documentação de segurança da Data API. Daí em diante, cada tabela/função recebe grant explícito |
| Só `service_role` acessa | Cada tabela: `revoke all ... from public, anon, authenticated` + `grant` mínimo para `service_role` |
| RLS ligado sem políticas | `enable row level security` em todas as tabelas. Bloqueia `anon`/`authenticated` mesmo se um grant escapar. O `service_role` ignora RLS |
| Funções | `revoke execute ... from public, anon, authenticated` + `grant execute ... to service_role` |
| Schema `private` | Funções de trigger e helpers. Não é exposto pela Data API e não recebe grants |
| GraphQL desligado | `drop extension if exists pg_graphql` (o app não usa, e a introspecção revelaria o schema) |
| `search_path` fixo | Toda função usa `set search_path = ''` e nomes qualificados (`public.accounts`) |
| `security definer` | Só nas funções de trigger de `private`, que precisam gravar em `audit_logs`. As RPCs são `security invoker` |

Os testes pgTAP (seção 10) verificam essas regras para **todas** as tabelas, então uma tabela nova sem RLS ou com grant indevido quebra o CI.

## 8. Funções SQL (RPC)

Modelo:

```sql
create function public.create_transaction_with_items(
  p_transaction jsonb,
  p_items       jsonb,
  p_split_shares jsonb,
  p_audit       jsonb            -- { "user_id": ..., "at": ... }
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- 1. insere a transação
  -- 2. insere os itens
  -- 3. insere o rateio
  -- 4. confere a integridade (soma dos itens = valor da transação)
  if (...) <> (...) then
    raise exception using
      errcode = 'P0001',
      message = 'TRANSACTION_ITEMS_SUM_MISMATCH';
  end if;
  return (p_transaction ->> 'id')::uuid;
end;
$$;

revoke execute on function public.create_transaction_with_items from public, anon, authenticated;
grant  execute on function public.create_transaction_with_items to service_role;
```

- A função roda numa transação só: um erro em qualquer passo desfaz tudo.
- Os IDs e as colunas de auditoria vêm do back-end (`IIdGenerator`, `IClock`), como nas escritas comuns.
- Erros de integridade usam `errcode = 'P0001'` e uma **chave** em `message` (em inglês, `SCREAMING_SNAKE_CASE`). O repositório converte a chave numa exceção de domínio, e o filtro global traduz para pt-BR.
- Leituras agregadas pesadas (relatórios, totais do mês) também podem ser funções `stable`, que devolvem só os números. A regra de privacidade continua no back-end.

### 8.1 Erros do Postgres → exceções de domínio

| SQLSTATE | Significado | Exceção |
|---|---|---|
| `23505` | unicidade | `EntityAlreadyExistsException` |
| `23503` | FK inexistente | `EntityNotFoundException` (da entidade referenciada) |
| `23514` | `CHECK` violado | `ValidationException` (indica bug: o DTO deveria ter barrado) |
| `P0001` + chave | regra de integridade da função | exceção mapeada pela chave |
| outro | — | `DatabaseException` (logada com detalhes, resposta genérica) |

## 9. Dados iniciais

| Dado | Onde | Por quê |
|---|---|---|
| Dados de teste do ambiente local | `supabase/seed.sql` | Só local; nunca vai para produção (`db push` não roda o seed). Cria dois usuários para logar: `davi@example.com` e `josy@example.com`, senha `senha-local-123`. O hash é calculado no próprio SQL com o `pgcrypto`, no mesmo formato do `BcryptPepperPasswordHasher`, usando o **pepper de desenvolvimento** do `backend/.env.example`; com outro `PASSWORD_PEPPER` no `backend/.env`, o login com eles falha. Coberto pelo pgTAP `125_seed_users` e pelo teste unitário do hasher |
| Instituições (Nubank, Itaú, Santander, Mercado Pago, Caju, Caixa) | migration com `insert` | Dado de referência, igual em todos os ambientes |
| Os dois usuários reais | script do back-end (`npm run user:create -w backend`), rodado uma vez | A senha não pode ficar em arquivo versionado |
| Categorias iniciais | migration com `insert` (14.2) | São do casal, iguais para os dois e editáveis depois pela tela (P4) |

## 10. Testes do banco (pgTAP)

`supabase test db` roda os arquivos `supabase/tests/*.test.sql` no banco local. Entram no `db-check.yml`.

| Arquivo | Verifica |
|---|---|
| `001_security.test.sql` | Para **toda** tabela de `public`: RLS ligado, `anon`/`authenticated` sem nenhum privilégio, `service_role` sem `delete` nas tabelas com `archived_at`. Para toda função de `public`: `execute` só para `service_role`. `pg_graphql` ausente |
| `002_audit.test.sql` | Toda tabela de negócio tem os triggers de auditoria e proteção. Insert/update/delete geram linha em `audit_logs`. Colunas omitidas não aparecem. `audit_logs` rejeita update/delete |
| `003_storage.test.sql` | Bucket `attachments` privado, com limite de tamanho e tipos permitidos |
| `004_constraints_core.test.sql` | Restrições do núcleo: carga inicial de instituições e categorias, unicidade parcial dos nomes (arquivado pode ser reutilizado), apelido único por dono |
| `1xx_<funcao>.test.sql` | Cada função RPC: caminho feliz e atomicidade (erro no meio não deixa sobras) |

As consultas de segurança usam o catálogo (`pg_tables`, `has_table_privilege`, `pg_trigger`), então cobrem automaticamente as tabelas futuras.

## 11. Storage

- Um bucket **privado**, `attachments`, declarado no `config.toml` (local) e criado por migration (`20261117170000_create_attachments_bucket.sql`), testado no `003_storage.test.sql`.
- Limite de tamanho e tipos permitidos (PDF, JPG, PNG, HEIC) configurados no bucket **e** validados no back-end. O limite cai de 10 MB para **4 MB** na fase 1: o envio passa pela API, e uma função da Vercel aceita no máximo 4,5 MB de corpo (14.2).
- Caminho: `<entidade>/<aaaa>/<mm>/<uuid>.<ext>`. O nome original do arquivo fica só em `attachments.file_name`, nunca no caminho.
- Download só por URL assinada de curta duração (5 min), gerada pelo back-end depois de checar a permissão (inclusive P2).
- Arquivo de anexo arquivado continua no bucket (histórico).

## 12. Limites do plano gratuito

| Limite (Supabase Free) | Impacto | Mitigação |
|---|---|---|
| Banco de 500 MB | Folgado para dois usuários por anos | Acompanhar no painel; o `backup.yml` registra o tamanho do dump |
| Storage de 1 GB | Comprovantes em foto podem crescer | Front-end reduz imagens antes do upload |
| Projeto **pausa após 7 dias sem atividade** | App fora do ar | O cron diário da Vercel (`daily-planning`) e o backup diário acessam o banco todo dia |
| Sem backup gerenciado | Perda total se o projeto for apagado | Backup próprio (seção 13) |

## 13. Backup e restauração

### 13.1 Destino (decidido em 2026-11-16)

**Releases de um repositório privado dedicado** (`guindani-davi/financeiro-backups`):
- Cada backup vira uma release com um arquivo anexado. Releases podem ser apagadas, então a retenção funciona de verdade (num repositório comum, arquivos apagados continuam no histórico do Git para sempre).
- Anexo de até 2 GB, sem prazo de expiração (os artefatos do Actions expiram em no máximo 90 dias).
- O acesso usa um *fine-grained token* com permissão só de `contents: write` nesse repositório (secret `BACKUP_REPO_TOKEN`).
- O repositório foi criado em 2026-11-17, com um README (o GitHub só cria releases em repositório com ao menos um commit).

### 13.2 Criptografia

- Ferramenta: [`age`](https://age-encryption.org/), pela implementação oficial em JavaScript (`age-encryption`, do autor do formato). O mesmo código gera a chave, cifra no backup e decifra no teste, sem instalar binários. Os arquivos são age padrão (chave X25519): qualquer ferramenta `age` os abre.
- Chaves geradas com `node scripts/backup/generate-age-key.mjs <arquivo>`: a privada vai só para o arquivo, a pública aparece na tela.
- O backup só usa a **chave pública** (variável `BACKUP_AGE_RECIPIENT`). A **chave privada** fica no gerenciador de senhas do Davi (e numa cópia offline) e no secret `BACKUP_AGE_IDENTITY`, usado só pelo teste de restauração.
- Mesmo que o repositório de backups vaze, os arquivos continuam ilegíveis sem a chave privada.

### 13.3 `backup.yml` (diário, 06:00 UTC = 03:00 em São Paulo)

1. `supabase link` com a senha do banco (a CLI escolhe a conexão que funciona no runner).
2. Três dumps com `supabase db dump --remote`:
   - `roles.sql` (`--role-only`) e `schema.sql`: guardados **como referência**; a restauração não depende deles (seção 13.4);
   - `data.sql` (`--data-only --use-copy --schema public`): **só o schema `public`**. As tabelas internas do Storage e do Auth não podem ser restauradas pelo papel `postgres` (o teste local falhou com `permission denied for table buckets_vectors`), e os arquivos vêm do passo seguinte.
3. `scripts/backup/download-storage.mjs` baixa todos os arquivos do bucket `attachments`.
4. `scripts/backup/manifest.mjs create` grava o `manifest.json`: data, última migration aplicada, linhas por tabela (contadas no próprio `data.sql`) e quantidade de arquivos.
5. `tar` + `zstd`, depois `scripts/backup/age-file.mjs encrypt` → `financeiro-AAAA-MM-DD.tar.zst.age`.
6. Release `daily-AAAA-MM-DD` no repositório de backups, com o resumo do manifesto nas notas. No dia 1, também `monthly-AAAA-MM`.
7. Retenção: apaga as releases `daily-*` com mais de 30 dias (e a tag). As `monthly-*` ficam para sempre.
8. Falha em qualquer passo: e-mail do GitHub (notificação padrão de workflow com falha).

O backup diário também acessa o banco todo dia, o que evita a **pausa por inatividade** do plano gratuito.

### 13.4 `backup-restore-test.yml` (dia 2 de cada mês, e manual)

1. Baixa a release mais recente e decifra com `BACKUP_AGE_IDENTITY`.
2. Sobe o Supabase local no runner e aplica **as nossas migrations até a versão registrada no manifesto**, sem seed (`supabase db reset --version <versão> --no-seed`).
3. Carrega os dados com os triggers desligados, para a auditoria não duplicar o log:

   ```bash
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --command 'SET session_replication_role = replica' \
     --file data.sql --dbname "$RESTORE_DB_URL"
   ```

4. `scripts/backup/manifest.mjs verify`: as linhas de cada tabela e a quantidade de arquivos precisam bater com o manifesto.
5. Roda os **testes pgTAP no banco restaurado** (`supabase test db`), provando que RLS, grants e auditoria voltaram.

> **Por que as migrations, e não o `schema.sql`:** restaurar o `schema.sql` num projeto novo deixa as tabelas **acessíveis ao papel `anon`**. Os grants padrão do projeto novo valem na criação das tabelas, e o dump não traz os `revoke` correspondentes. O teste local mostrou isso (`anon` conseguia ler `users`). As migrations recriam exatamente as permissões certas.

> **Decidido em 2026-11-16: teste automático.** O custo é a chave privada ficar num secret do GitHub (só neste workflow). Foi aceito porque um backup que nunca foi restaurado não é confiável. A cópia offline da chave continua sendo o caminho se o GitHub ficar indisponível.

### 13.5 Runbook: restaurar produção

1. Confirmar o problema e **parar as escritas**: pausar o deploy de produção na Vercel.
2. Escolher o backup: `gh release list -R guindani-davi/financeiro-backups`. Baixar o `.age` e decifrar com a chave privada:

   ```bash
   BACKUP_AGE_IDENTITY="$(cat <arquivo-da-chave>)" node scripts/backup/age-file.mjs decrypt <backup>.tar.zst.age backup.tar.zst
   ```

3. Ensaiar no Supabase **local**, com os mesmos passos do teste (seção 13.4).
4. Em produção (projeto atual ou um **novo**):
   1. aplicar as migrations: `supabase link` e `supabase db push --remote --yes` (num projeto novo, todas; o `manifest.json` diz qual era a última);
   2. carregar o `data.sql` com o comando da seção 13.4, apontando para a conexão do projeto;
   3. enviar os arquivos: `node scripts/backup/restore-storage.mjs <pasta-do-backup>`, com `SUPABASE_URL` e `SUPABASE_SECRET_KEY` do projeto;
   4. rodar `supabase test db --remote` para conferir as regras de segurança.
5. Projeto novo: atualizar `SUPABASE_URL` e `SUPABASE_SECRET_KEY` na Vercel e `SUPABASE_PROJECT_REF`/`SUPABASE_DB_PASSWORD` no GitHub, e reimplantar.
6. Conferir os saldos de cada conta no app contra os bancos. O que aconteceu entre o backup e o incidente é relançado à mão.

## 14. Fase 1: contas, categorias e transações

> Escrito no início da fase 1 (2026-11-22). Casos de uso e regras em [casos de uso, fase 1](diagramas/casos-de-uso.md#fase-1--especificação-dos-casos-de-uso).

### 14.1 Princípio: cada fase cria só o que usa

As tabelas nascem com as colunas que a fase usa. As colunas das fases seguintes entram nas migrations delas. Exemplos: parcelas na fase 2 (refeitas na virada, seção 20); rateio na fase 4; dias de fechamento e vencimento do cartão na virada. O [ER](diagramas/modelo-de-dados.md) continua mostrando o modelo completo.

### 14.2 Migrations (uma por PR da fase)

| PR | Migration | Conteúdo |
|---|---|---|
| 2 | `create_institutions_and_accounts` | `institutions` (+ carga das seis instituições), `account_type`, `accounts`, `get_account_balances()` |
| 3 | `create_categories` | `category_kind`, `categories`, `subcategories` (+ carga inicial das duas árvores), triggers que impedem trocar o tipo da categoria e a categoria da subcategoria |
| 4 | `create_transactions` | `transaction_type`, `transactions`, `transaction_items`, triggers de integridade, `create_transaction_with_items()`, `update_transaction_with_items()`, `list_transactions()`, `reclassify_subcategory_items()`, nova `get_account_balances()` (soma as transações), trigger que impede tornar privada uma subcategoria usada em conta do casal |
| 5 | `create_transfer_functions` | regra das pontas no trigger de integridade (`TRANSFER_LEGS_INVALID`), `create_transfer()`, `update_transfer()`; excluir é um `update` simples das duas pontas (mesmo `updated_at`) |
| 6 | `create_attachments` | `attachments`; limite do bucket passa de 10 MB para 4 MB |
| 7 | `create_dashboard_functions` | `get_month_totals()` |

### 14.3 Tabelas

Todas com as colunas de auditoria (4.3), RLS, grants mínimos e `private.enable_auditing` (seção 5).

| Tabela | Colunas | Restrições |
|---|---|---|
| `institutions` | `name`, `archived_at` | nome 1–60; único `lower(name)` entre ativas |
| `accounts` | `owner_id` (null = casal), `institution_id`, `type`, `nickname`, `opening_balance_cents`, `opening_balance_date`, `archived_at` | apelido 1–60; único `(owner_id, lower(nickname)) nulls not distinct` entre ativas |
| `categories` | `kind` (`expense`/`income`), `name`, `sort_order`, `archived_at` | nome 1–40; único `(kind, lower(name))` entre ativas |
| `subcategories` | `category_id`, `name`, `is_private`, `is_essential`, `sort_order`, `archived_at` | nome 1–40; único `(category_id, lower(name))` entre ativas |
| `transactions` | `account_id`, `transaction_date`, `reference_month`, `amount_cents`, `type`, `original_description` (removida em 2026-12-01, seção 21.6), `description`, `transfer_id`, `archived_at` | `amount_cents <> 0`; sinal por tipo (despesa < 0, receita > 0); `transfer_id` preenchido **se e só se** `type = 'transfer'`; `reference_month` no dia 1; descrições até 200 |
| `transaction_items` | `transaction_id`, `subcategory_id`, `amount_cents`, `notes` | `amount_cents > 0`; notas até 500. Sem `archived_at`: apagável (6.4) |
| `attachments` | `transaction_id`, `storage_path`, `file_name`, `mime_type`, `size_bytes`, `archived_at` | `storage_path` único; `mime_type` na lista permitida; `size_bytes` entre 1 e 4 MB; nome até 200 |

Índices além das FKs: `transactions (account_id, transaction_date desc)`, `transactions (reference_month)`, `transactions (transfer_id) where transfer_id is not null`.

### 14.4 Integridade que o banco garante (triggers de restrição)

Regras que envolvem mais de uma linha não cabem em `CHECK`. Elas ficam num **trigger de restrição adiado** (`constraint trigger ... deferrable initially deferred`), que roda no fim da transação do banco, depois de todos os inserts da função. Assim valem também para uma escrita que fuja das funções RPC:

| Chave do erro (`P0001`) | Regra |
|---|---|
| `TRANSACTION_ITEMS_SUM_MISMATCH` | despesa/receita: soma dos itens = `abs(amount_cents)`, com pelo menos um item |
| `TRANSACTION_ITEMS_NOT_ALLOWED` | transferência/ajuste: nenhum item |
| `SUBCATEGORY_KIND_MISMATCH` | o tipo da categoria do item combina com o da transação |
| `PRIVATE_ITEM_ON_SHARED_ACCOUNT` | item em subcategoria privada só em conta com dono |
| `TRANSFER_LEGS_INVALID` | um `transfer_id` ativo tem exatamente duas pontas, em contas diferentes, com valores opostos, mesma data e competência  |
| `SUBCATEGORY_USED_ON_SHARED_ACCOUNT` | trigger comum em `subcategories`: não vira privada se já tem item em conta do casal (a regra acima ficaria falsa para os antigos) |
| `SUBCATEGORY_USED_BY_OTHER_OWNER` | trigger comum em `subcategories`: a marcação de privada não muda (nos dois sentidos) se há lançamento ativo em conta de outra pessoa; quem pede é o `updated_by` (G39) |
| `SUBCATEGORY_HAS_SHARES` | trigger comum em `subcategories`: não vira privada se algum item dela tem rateio ou link de reembolso (G23 ficaria falsa para os antigos) |

O trigger de integridade é **uma função só**, sem chamar outra: o `service_role` não tem acesso ao schema `private`, e uma chamada aninhada falharia na hora de rodar (o pgTAP `101` roda como `service_role` para pegar isso).

As regras de **negócio** (quem pode alterar, conta arquivada, data antes do saldo inicial, subcategoria arquivada) ficam no service, como manda o princípio 4. O banco cuida só do que deixaria os dados incoerentes.

### 14.5 Funções SQL

Todas `security invoker`, `set search_path = ''`, `execute` só para `service_role`, com teste pgTAP de caminho feliz e de atomicidade (seção 10).

| Função | Faz |
|---|---|
| `get_account_balances()` | saldo inicial + soma das transações ativas, por conta |
| `reclassify_subcategory_items(p_from, p_to, p_owner_id, p_audit)` | move os itens de uma subcategoria para outra (só de contas do `p_owner_id`, quando informado) e devolve quantos moveu |
| `create_transaction_with_items(p_transaction, p_items)` | insere transação e itens |
| `update_transaction_with_items(p_transaction, p_items, p_expected_updated_at)` | atualiza só se `updated_at` bater, troca os itens; devolve `false` em conflito |
| `list_transactions(p_viewer_id, p_filters, p_page, p_limit)` | página + total + soma (`sum_cents`, com sinal, de todo o resultado), já sem as transações do outro que só têm itens privados (UC-17). Filtros: competência ou datas, conta, dono, tipo, texto, subcategoria, categoria, faixa de valor sem sinal e pessoa com parte (migration `20261230120000`; categoria e pessoa respeitam a privacidade como a subcategoria) |
| `create_transfer` / `update_transfer` | as duas pontas juntas; a edição só vale se as duas ainda tiverem o `updated_at` lido (as pontas são sempre gravadas com o mesmo) |
| `get_month_totals(p_reference_month)` | totais por tipo, categoria, subcategoria, privacidade e dono da conta |

### 14.6 Exceção às colunas de auditoria: dados de referência

As cargas iniciais por migration (instituições e categorias) rodam antes de existir qualquer usuário (no banco local, o `seed.sql` roda depois das migrations). Por isso `created_by`/`updated_by` aceitam `NULL` em `institutions`, `categories` e `subcategories`, como já acontece em `users`. O back-end continua preenchendo sempre; `NULL` só aparece nas linhas da carga.

### 14.7 Testes pgTAP novos

- `001_security` e `002_audit` cobrem as tabelas novas sozinhos (leem o catálogo).
- `004_constraints_core`: carga inicial, unicidade parcial dos nomes, apelido único por dono.
- `101_transactions` (roda como `service_role`): cada regra da 14.4 com a chave de erro esperada; atomicidade; edição com conflito; saldo; privacidade e paginação de `list_transactions`; reclassificação restrita ao dono. Como os triggers são adiados e o teste nunca faz commit, ele chama as funções por wrappers que forçam a checagem (`set constraints all immediate`).
- `134_transaction_list_filters`: categoria, faixa de valor, pessoa, soma do resultado e categoria privada.
- `102_transfers` e `105_month_totals`. A reclassificação e a privacidade de `list_transactions` (o outro não vê transação só de mesada; vê a mista; filtro por subcategoria privada) ficaram no `101_transactions`.

## 15. Pendências deste documento

- [x] Validado na fase 0: o bucket `attachments` foi criado pela migration em produção (privado, 10 MB, PDF/JPEG/PNG/HEIC); o projeto roda Postgres 17; o `db dump` funciona no backup diário.

## 16. Fase 2: Open Finance

> Escrito no início da fase 2 (2026-11-23), depois da inspeção dos dados reais. **Histórico**: a integração foi abandonada em 2026-11-30 e quase tudo desta seção sai do banco na [seção 20](#20-virada-para-o-manual). Fica registrado para explicar as migrations antigas, que nunca são editadas. Casos de uso em [casos de uso, fase 2](diagramas/casos-de-uso.md#fase-2--open-finance-abandonada).

### 16.1 Migrations (uma por PR da fase)

| PR | Migration | Conteúdo |
|---|---|---|
| 2 | `create_open_finance_connections` | `provider_credentials`, `connection_status`, `open_finance_connections`; em `accounts`: `source`, `connection_id`, `external_id` |
| 3 | `create_open_finance_sync` | em `transactions`: `source`, `external_id`, `bank_status`, `review_status`, `counterparty`, `provider_category`, `provider_category_id`, `operation_type`; novos `transaction_type`; `sync_runs`; `upsert_open_finance_transactions()`; integridade e privacidade ajustadas (16.4) |
| 4 | `create_inbox` | `update_transaction_with_items` marca como revisada; filtro `reviewStatus` em `list_transactions`; `get_unclassified_totals()` para o "A classificar" do painel |
| 5 | `create_rules` | `rules`; `upsert_open_finance_transactions` passa a gravar tipo, itens e revisão decididos pelas regras; `classify_imported_transaction()` |
| 6 | `create_card_bills` | `card_bills`, `upsert_card_bills()`; em `transactions`: `card_bill_id`, `installment_number`, `installment_count`, `purchase_date`; o upsert de transações liga a compra à fatura e grava a parcela |
| 7 | `create_matches` | casamentos (UC-25): `match_dismissals`, `find_match_suggestions()`, `accept_match()`; `transfer_id` também liga o pagamento de fatura casado; integridade ajustada (16.4) |

### 16.2 Tabelas e colunas

| Tabela / coluna | Detalhe |
|---|---|
| `provider_credentials` | `user_id` (único entre as ativas), `provider` (`pluggy`), `client_id`, `encrypted_client_secret`, `archived_at`. O secret cifrado fica **fora do `audit_logs`** (como `hashed_password`) |
| `open_finance_connections` | `user_id`, `provider`, `external_item_id` (único entre as ativas), `institution_id`, `status` (`active`, `error`, `expired`), `consent_expires_at`, `last_synced_at`, `last_error`, `webhook_token` (aleatório, para a URL do webhook), `archived_at` |
| `accounts.source` | `manual` (padrão) ou `open_finance` |
| `accounts.connection_id`, `accounts.external_id` | Vínculo com a conta do Pluggy. Único `(connection_id, external_id)` entre as ativas. Só contas do mesmo dono da conexão |
| `transactions.source` | `manual` (padrão) ou `open_finance` |
| `transactions.external_id` | Id da transação no Pluggy. Único `(source, external_id)` (G11) |
| `transactions.bank_status` | `posted` (padrão; manuais) · `pending` · `canceled`. **`canceled` sai de saldos, listas e painel**, como `archived_at` |
| `transactions.review_status` | `reviewed` (padrão; manuais) · `pending` (importada sem revisão) |
| `transactions.counterparty` | `jsonb` `{ name, documentType, document }` do Pix/TED, quando vier |
| `transactions.provider_category`, `provider_category_id`, `operation_type` | Classificação do Pluggy, imutável (G12) |
| `transaction_type` | ganha `card_bill_payment`, `investment_deposit`, `investment_withdrawal`, `refund` |
| `sync_runs` | `connection_id`, `started_at`, `finished_at`, `status` (`running`, `success`, `error`), `counts` (`jsonb`: novas, atualizadas, canceladas), `error`. Sem `audit_logs` (registro de sistema, 6.1) |
| `rules` | `name`, `priority` (menor primeiro), `is_active`, `owner_id` (quem criou), `archived_at`. **Condições em colunas** (todas as preenchidas precisam casar, ao menos uma): `account_id`, `description_contains`, `provider_category`, `counterparty_document`, `direction` (`in`/`out`), `min_amount_cents`, `max_amount_cents` (sem sinal). **Ações**: `action_type`, `action_subcategory_id`, `mark_reviewed` (ao menos tipo ou subcategoria). Colunas em vez de `jsonb` para ter chaves estrangeiras e checks no banco. A regra que leva a uma subcategoria privada só aparece e vale para `owner_id` |
| `card_bills` | `account_id`, `external_id`, `reference_month` (mês do vencimento), `closing_date`, `due_date`, `total_cents`, `minimum_payment_cents`, `paid_cents` (soma dos pagamentos que o banco informa). Único `(account_id, external_id)`. Só as faturas **fechadas** (é o que o `/bills` traz) |
| `transactions.card_bill_id`, `installment_number`, `installment_count`, `purchase_date` | Fatura em que a compra caiu (`billId`, que só aparece depois do fechamento: a sincronização liga as compras antigas quando ele chega) e a parcela. **Sem tabela de compras parceladas**: a compra é reconhecida na leitura pelo cartão + data da compra + nº de parcelas + valor da parcela (sem data, pela descrição). O Pluggy só manda as parcelas já lançadas, então não há o que guardar além delas |

### 16.3 Credenciais cifradas (removidas)

> A cifra, a `ENCRYPTION_KEY` e as credenciais saem na virada (seção 20).


- `ICipher` com **AES-256-GCM** (`node:crypto`), chave de 32 bytes em `ENCRYPTION_KEY` (base64), cadastrada só na Vercel.
- Formato gravado: `v1:<iv>:<authTag>:<ciphertext>` (base64). O prefixo de versão permite trocar a chave no futuro (decifra com a antiga, cifra com a nova).
- O secret decifrado só existe em memória, durante a chamada ao Pluggy. A `apiKey` do Pluggy (vale 2 h) fica em cache em memória por conexão, durante a execução.
- Perder a `ENCRYPTION_KEY` não perde dados: basta cada um cadastrar o secret de novo. Por isso ela não entra no backup.

### 16.4 Integridade e privacidade (ajustes)

- **Itens obrigatórios só depois da revisão**: despesa/receita com `review_status = pending` pode ficar sem itens (chegou do banco e ninguém classificou). Revisada, a regra da soma (14.4) volta a valer. Se tiver itens, a soma vale sempre.
- **Tipos novos sem itens**: `card_bill_payment`, `investment_*` e `refund` seguem a regra da transferência/ajuste (nenhum item). Na fase 4, `refund` ganha os vínculos com o que reembolsa.
- **Caixa de entrada só para o dono (G13)**: em `list_transactions`, uma transação `review_status = pending` de conta com dono só é visível para o dono. O `AllowancePrivacyPolicy.isVisible` ganha a mesma regra.
- **Casamentos (PR 7)**: as pontas de uma transferência casada a partir do banco podem ter datas diferentes (até 3 dias; a data do banco não muda); o pagamento de fatura casado usa `transfer_id` para ligar a conta corrente ao cartão; transação **arquivada** não passa mais pelas regras de itens (o lançamento manual casado com a importada é arquivado depois de passar os itens para ela). As pontas da transferência continuam conferidas mesmo ao arquivar.
- **`canceled` conta como excluída**: `get_account_balances`, `list_transactions` e `get_month_totals` filtram `bank_status <> 'canceled'` junto com `archived_at is null`.
- **Painel**: transações importadas ainda sem itens não entram nas categorias; o painel mostra "R$ X a classificar" por pessoa (as do outro, só o total).

### 16.5 Funções SQL

| Função | Faz |
|---|---|
| `upsert_open_finance_transactions(p_account_id, p_rows, p_window_start, p_audit)` | Numa transação: atualiza status/valor/data das pendentes que mudaram no banco (se o valor mudou, os itens saem e ela volta para a revisão, porque a soma não fecharia mais); insere as novas como não revisadas; marca `canceled` as pendentes da conta, dentro da janela, que não vieram. Devolve as contagens |
| `classify_imported_transaction(p_id, p_type, p_items, p_review_status, p_expected_updated_at, p_audit)` | "Aplicar regras": classifica uma importada ainda não revisada e sem itens; `false` se mudou |
| `upsert_card_bills(p_account_id, p_rows, p_audit)` | Faturas por `(account_id, external_id)` |
| `get_month_totals` | passa a ignorar `canceled` |
| `get_unclassified_totals(p_reference_month)` | Importadas de despesa/receita ainda sem itens, por tipo e dono da conta: o painel soma no mês como "A classificar" (o outro vê só o total) |

### 16.6 Mapeamento Pluggy → app (da inspeção; histórico)

| Pluggy | App |
|---|---|
| `amount` em conta `BANK` | igual |
| `amount` em conta `CREDIT` | **invertido** (G14) |
| `status` `PENDING` / `POSTED` | `bank_status` `pending` / `posted` |
| `date` | `transaction_date` (dia, em São Paulo) |
| cartão: `creditCardMetadata.billId` / `billForecastDate` | `reference_month` = competência da fatura; senão, mês da data |
| `description` | `original_description` e `description` |
| `category`, `categoryId`, `operationType` | `provider_category`, `provider_category_id`, `operation_type` |
| `paymentData.payer`/`receiver` (o lado que não é a conta) | `counterparty` |
| `operationType` `PAGAMENTO_FATURA` | tipo sugerido `card_bill_payment` |
| `RESGATE_APLIC_FINANCEIRA` / aplicações | `investment_withdrawal` / `investment_deposit` |
| `ESTORNO` | `refund` |
| resto | `expense` se o valor (já no sinal do app) for negativo, `income` se positivo |

## 17. Fase 3: Planejamento

> Escrito no início da fase 3 (2026-11-26). Casos de uso em [casos de uso, fase 3](diagramas/casos-de-uso.md#fase-3--especificação-dos-casos-de-uso).

### 17.1 PRs e migrations

| PR | Entrega | Migration |
|---|---|---|
| 1 | Este documento, os casos de uso e o diagrama do job diário | — |
| 2 | Compromissos e ocorrências: cadastro, geração, ligar/pular/informar valor, tela Contas da casa, job diário só com a geração | `create_commitments`: `commitment_recurrence`, `commitment_amount_type`, `payment_method`, `occurrence_status` (o tipo usa `category_kind`), `commitments`, `commitment_amounts`, `commitment_occurrences`, triggers de integridade (17.3), `ensure_commitment_occurrences()` |
| 3 | Sugestões de vínculo, ação "ligar ao compromisso" nas regras, valor estimado pela média (as regras e a parte do Open Finance saem na virada, seção 20; as sugestões viram a pergunta no formulário) | `create_occurrence_suggestions`: `occurrence_dismissals`, `find_occurrence_suggestions()`; `rules.action_commitment_id`; o upsert do Open Finance liga pela regra; `accept_match` passa o vínculo para a importada |
| 4 | Orçamento, modo Emergência, previsto x realizado e o resumo no painel | `create_budget`: `budget_mode`, `budget_lines`, `budget_month_overrides`, `budget_months`, trigger da categoria. O cálculo do mês fica no back-end (17.4) |
| 5 | Mesadas, tela Mesada e a mesada no orçamento | `create_allowances`: `allowance_kind`, `allowances`, `get_allowance_spending()`. Sobra e acumulado no back-end (17.4); o orçamento passa a somar as mesadas |
| 6 | Avisos: central, preferências, e-mail-resumo no job diário | `create_notifications`: `notification_type`, `notifications`, `notification_preferences` |

O job diário (`GET /api/jobs/daily-planning`, `0 10 * * *` = 7h em São Paulo) entra no PR 2 e cresce nos PRs 3 e 6. No Hobby cada cron roda uma vez por dia (±59 min). Desde a virada (2026-11-30), é o único cron do app.

### 17.2 Tabelas

| Tabela | Colunas e restrições |
|---|---|
| `commitments` | `name` (1–80), `kind` (`expense`/`income`), `subcategory_id` (do mesmo tipo e **não privada**: trigger, como a regra de conta do casal), `recurrence` (`monthly`; check), `due_day` (1–31), `amount_type` (`fixed`/`estimated`/`monthly_input`), `payer_id` (null = casal), `default_account_id` (null), `payment_method` (`boleto`/`pix`/`card`/`auto_debit`/`other`, null), `is_essential`, `reminder_days_before` (0–30, padrão 3), `start_month` (dia 1), `archived_at`. Nome único entre os ativos (`lower(name)`) |
| `commitment_amounts` | `commitment_id`, `amount_cents` (> 0), `valid_from` (dia 1). Único `(commitment_id, valid_from)`. `monthly_input` não tem versões; `fixed` precisa de ao menos uma; `estimated` usa a versão como valor de partida |
| `commitment_occurrences` | `commitment_id`, `reference_month`, `due_date`, `expected_amount_cents` (null = a informar), `status` (`expected`/`settled`/`skipped`), `transaction_id` (único quando não nulo), `notes`. Único `(commitment_id, reference_month)`. Check: `settled` ⇔ `transaction_id` não nulo |
| `occurrence_dismissals` | `user_id`, `occurrence_id`, `transaction_id`, `dismissed_at`. Único pelos três. Fica depois da virada: guarda o "Não" da pergunta do formulário (UC-32) |
| `rules.action_commitment_id` | Compromisso a ligar (null). Sai com `rules` na virada (seção 20) |
| `budget_lines` | `category_id` (de despesa), `amount_cents` e `emergency_amount_cents` (≥ 0; null nos dois = linha encerrada a partir daí), `valid_from` (dia 1). Único `(category_id, valid_from)`. Trigger: não aceita a categoria da mesada (a que tem subcategorias privadas) |
| `budget_month_overrides` | `reference_month`, `category_id`, `amount_cents`, `emergency_amount_cents`. Único `(reference_month, category_id)` |
| `budget_months` | `reference_month` (único), `mode` (`normal`/`emergency`). Sem linha = `normal` |
| `allowances` | `user_id`, `kind` (`basic`/`extra`), `amount_cents` (≥ 0), `valid_from` (dia 1). Único `(user_id, kind, valid_from)` |
| `notifications` | `user_id`, `type`, `reference_key` (id da ocorrência ou o cartão + mês da fatura calculada), `title`, `body`, `link`, `created_at`, `read_at`, `resolved_at`, `emailed_at`. Único `(user_id, type, reference_key)`: o job é idempotente. Sem colunas de auditoria e sem `audit_logs` (registro de sistema). A geração (`notifications/policies/notification-rules.ts`) e o e-mail-resumo ficam no back-end; o e-mail que falha é tentado de novo por até 3 dias |
| `notification_preferences` | `user_id`, `type`, `email` (bool). Único `(user_id, type)`. Sem linha = padrão do tipo (UC-38) |

Todas com as colunas de auditoria, RLS sem políticas e o trigger de log (6), exceto onde indicado. Valores em centavos, meses como `date` no dia 1 (check `extract(day) = 1`).

### 17.3 Integridade

- **Ocorrência ligada** (trigger de restrição adiado, como os da 14.4): a transação existe, não está arquivada, é despesa (num compromisso de despesa) ou receita (num de receita), com o sinal certo, e não é só de itens privados. Ajuste e transferência não pagam conta.
- **Subcategoria do compromisso**: do mesmo tipo e não privada (trigger `before`); e a subcategoria de um compromisso ativo não pode virar privada.
- **Geração pelo job**: sem usuário na requisição, as ocorrências ficam em nome de quem alterou o compromisso por último (`updated_by`), porque as colunas de auditoria exigem um usuário.
- **Transação que sai de cena**: ao arquivar uma transação ligada, a ocorrência volta a `expected` (trigger em `transactions`).
- **Privacidade**: o compromisso não aceita subcategoria privada, então nenhuma ocorrência revela mesada. A ocorrência mostra a transação ligada pelo mesmo caminho de leitura das transações (UC-17).

### 17.4 Funções SQL

| Função | Faz |
|---|---|
| `ensure_commitment_occurrences(p_from_month, p_to_month, p_today, p_audit)` | Cria as ocorrências que faltam dos compromissos ativos no intervalo, com vencimento e valor previsto (`fixed`: versão vigente; `estimated`: média das 3 últimas pagas sem os itens privados de cada uma (o previsto aparece para os dois), senão a versão (a média entra no PR 3; no PR 2, a versão); `monthly_input`: null; o previsto digitado numa ocorrência, `is_amount_manual`, não é sobrescrito). Também atualiza o previsto das ainda `expected` quando a versão vigente mudou. Devolve quantas criou |
| Ligar, pular, desfazer e informar o previsto | `update` simples com `updated_at` esperado (optimistic locking), sem função: o trigger adiado da 17.3 confere a transação ligada e o único em `transaction_id` impede pagar duas ocorrências com ela |
| `find_occurrence_suggestions(p_viewer_id)` | Pares ocorrência prevista × transação visível para quem vê, pelos critérios do UC-32. Na virada, perde o ramo das importadas e passa a servir à pergunta do formulário (±10 dias do vencimento, item na subcategoria do compromisso). A lista de candidatas na tela da ocorrência é uma consulta do back-end (±15 dias, sem filtro de subcategoria) |
| Orçamento do mês (PR 4: **no back-end**, `budget/policies/budget-month.ts`, em vez de uma função SQL) | A partir de `get_month_totals`, das ocorrências do mês (geradas antes, G18), das linhas, ajustes e modo. Por categoria de despesa: orçado (conforme o modo; ajuste do mês no lugar da linha), realizado (itens com competência no mês), a pagar (ocorrências `expected`; no modo Emergência, só as essenciais, e as outras viram "a cortar"), saldo e o realizado por subcategoria (a mesada de outra pessoa só como "Mesada — {nome}", P2). Mais as receitas previstas × recebidas (o "a classificar" saiu na virada). Ficou no back-end para reaproveitar a privacidade do painel (`AllowancePrivacyPolicy`) e ter teste unitário |
| Gravações do orçamento | Versão da linha, ajuste do mês e modo: cada gravação define o valor inteiro (sem mesclar campos), então vale a última, sem `updated_at` esperado; o log guarda as anteriores. O ajuste do mês pode ser apagado (volta a valer a linha) |
| `get_allowance_spending(p_from_month, p_to_month)` | Gasto da mesada por pessoa, mês e subcategoria: itens de despesa em subcategorias privadas, nas contas da pessoa (PR 5) |
| Resumo da mesada (PR 5: **no back-end**, `budget/policies/allowances.ts`) | Por pessoa e mês, desde a primeira versão: valor (básica + extra; só básica nos meses em Emergência), gasto, sobra (`max(0, valor − gasto)`) e acumulado. A subcategoria do gasto só vai para a própria pessoa; para a outra, só os totais (P2). No orçamento, a categoria da mesada orça a soma das mesadas vigentes (normal: básica + extra; emergência: só a básica) |

### 17.5 Testes pgTAP novos

- `109_commitments`: geração idempotente, dia 31 em mês curto, versões, `estimated` pela média, arquivar pula as futuras, subcategoria privada recusada.
- `110_occurrence_links`: as regras da 17.3, volta a prevista ao arquivar, sugestões (janela, subcategoria, privacidade).
- `111_budget`: categoria de despesa e não da mesada, uma versão por mês, os dois valores juntos (ou nulos para encerrar). O cálculo do mês tem teste unitário (`budget-month.spec.ts`) e e2e.
- `112_allowances`: uma versão por pessoa, tipo e mês; vigência no dia 1; o gasto conta só itens privados, por subcategoria e no intervalo. Sobra, acumulado, Emergência e a visão do outro têm teste unitário (`allowances.spec.ts`) e e2e.
- `113_notifications`: um aviso por pessoa, tipo e referência (o job roda de novo sem repetir). As regras de cada aviso têm teste unitário (`notification-rules.spec.ts`) e o job, e2e (com o e-mail falso).

## 18. Fase 4: Terceiros e benefícios

> Escrito no início da fase 4 (2026-11-27). Casos de uso em [casos de uso, fase 4](diagramas/casos-de-uso.md#fase-4--especificação-dos-casos-de-uso).

### 18.1 PRs e migrations

| PR | Entrega | Migration |
|---|---|---|
| 1 | Este documento e os casos de uso | — |
| 2 | Pessoas e rateio (lançamento e edição), propagação às parcelas da mesma compra, parte do casal nos totais (painel, orçamento, mesada) | `create_people_and_splits`: `people`, `split_shares` (`on delete cascade` com o item); `create/update_transaction_with_items` gravam as partes que vêm em `items[].shares`; `list_transactions` devolve as partes; `get_month_totals` devolve a parte do casal (item todo de outras pessoas sai). Integridade num só trigger adiado (`check_split_shares`) em partes, itens e no tipo da transação |
| 3 | Reembolsos: vincular a partes, itens, crédito ou receita; sugestões (Pix da pessoa, estorno do cartão; saem na virada, seção 20); despesa líquida nos totais | `create_refunds`: `refund_link_kind`, `refund_links`, `refund_dismissals`, `save_refund_links()`, `find_refund_suggestions()`; `get_month_totals` abate os estornos e soma o excedente que virou receita |
| 4 | A receber por pessoa, baixas, crédito e o total no Início | `create_write_offs`: `refund_write_offs`, `get_receivables()`; `get_month_totals` soma as baixas como despesa |
| 5 | Caju: lançamento rápido, renda × benefícios, composição por tipo de conta, orçamento total ou bolso | `split_benefit_totals`: `get_month_totals` devolve `is_benefit` (conta do tipo `benefit`) e separa benefício e bolso; os repositórios juntam as linhas com `benefitCents`. Benefícios = receitas em contas de benefício |

### 18.2 Tabelas

| Tabela | Colunas e restrições |
|---|---|
| `people` | `name` (1–80, único entre as ativas, `lower`), `pix_key` (nulo), `notes`, `archived_at`. A coluna `document` (CPF/CNPJ) saiu em 2026-12-01 (seção 21.6) |
| `split_shares` | `transaction_item_id`, `person_id`, `expected_amount_cents` (> 0). Único `(transaction_item_id, person_id)`. Apagável (recriada com os itens, como `transaction_items`). Trigger adiado: a soma das partes de um item não passa do item; item só de despesa e não privado (G23) |
| `refund_links` | `refund_transaction_id`, `kind` (`share`/`item`/`credit`/`income`), `split_share_id` (em `share`), `transaction_item_id` (em `item`), `person_id` (em `credit`), `income_subcategory_id` (em `income`), `amount_cents` (> 0). Check: só o alvo do tipo preenchido. Trigger adiado: transação `refund` de entrada, ativa; soma dos vínculos ≤ valor; parte em `share` com recebido ≤ esperado; item em `item` de despesa e não privado |
| `refund_dismissals` | `user_id`, `refund_transaction_id`, `target_key`, `dismissed_at`. Sai com as sugestões na virada (seção 20) |
| `refund_write_offs` | `split_share_id`, `amount_cents` (> 0), `subcategory_id` (despesa, não privada), `reference_month`, `reason`, `archived_at` (desfazer = arquivar). Trigger: recebido + baixado ≤ esperado |

Todas com auditoria, RLS sem políticas e log (6). Crédito de uma pessoa = soma dos vínculos `credit` dela − o crédito já aplicado (aplicar crédito move o valor de um vínculo `credit` para vínculos `share` do mesmo reembolso).

### 18.3 Totais (parte do casal e despesa líquida)

`get_month_totals` passa a devolver, por subcategoria e dono da conta:

- despesa = itens − partes de pessoas (G22) − estornos sem pessoa ligados ao item (G26, no mês do item) + baixas (G27, no mês da baixa, na subcategoria escolhida);
- receita = itens + o excedente de reembolso que virou receita (na subcategoria escolhida, no mês do reembolso).

Cada linha vem separada por tipo de conta (`is_benefit`, PR 5): o painel mostra renda × benefícios e a composição da categoria, e o orçamento pode ser visto só pelo bolso.

Painel, orçamento, mesada e previsto × realizado passam a usar esses valores sem mudar o próprio código.

### 18.4 Funções SQL

| Função | Faz |
|---|---|
| `save_refund_links(p_refund_id, p_links, p_expected_updated_at, p_audit)` | Troca todos os vínculos de um reembolso numa transação (optimistic locking pelo `updated_at` do reembolso) |
| `get_open_shares(p_person_id)` | Partes com recebido + baixado < esperado (só reembolsos e baixas ativos contam), das mais antigas para as mais novas, com a subcategoria do item (padrão da baixa) |
| `find_refund_purchases(p_viewer, p_refund_id)` | Itens de despesa visíveis, fora da mesada, até 90 dias antes do reembolso, com a parte do casal e o já estornado por outros reembolsos; mesma conta e mesmo valor primeiro. O total da compra de outro dono é a soma dos itens não privados (como o `redact`), para não revelar a mesada |
| `find_refund_suggestions(p_viewer)` | Sugestões pelo documento da contraparte e pelo estorno importado. **Saiu na virada** (seção 20); `find_refund_purchases` fica |
| `get_receivables()` | Por pessoa: esperado, recebido, baixado e crédito (o saldo em aberto e as partes em aberto o back-end monta com `get_open_shares`) |

Ids estáveis (PR 3): editar uma transação mantém o id do item que vem com `items[].id` e o da parte da mesma pessoa no mesmo item, para os vínculos de reembolso continuarem valendo (as chaves de `refund_links` para itens e partes são adiadas). O back-end recusa (`REFUND_LINKED`) a edição que apagaria um item vinculado ou uma parte que recebeu reembolso ou tem baixa (PR 4), tiraria o tipo despesa dele ou o tipo reembolso de uma transação com vínculos. Os vínculos de um reembolso arquivado deixam de contar.

### 18.5 Parcelas (decisão de 2026-11-27)

A compra parcelada era reconhecida pelas parcelas importadas (cartão + data da compra + nº de parcelas + valor da parcela), e a sincronização copiava itens e partes para a parcela nova. **Na virada (seção 20)**, a compra parcelada passa a ser criada de uma vez no formulário: as N parcelas nascem com os mesmos itens e partes, e editar o rateio de uma oferece copiar para as outras da mesma compra (a cópia já existente continua, sem a parte da sincronização).

### 18.6 Testes pgTAP novos

- `114_splits`: soma das partes ≤ item; sem rateio em item privado ou de receita; parte do casal em `get_month_totals`.
- `115_refunds`: alvos por tipo; soma dos vínculos; recebido ≤ esperado; despesa líquida no mês do item; excedente como receita (as sugestões saem na virada).
- `116_write_offs`: recebido + baixado ≤ esperado; baixa como despesa no mês dela; desfazer.

## 19. Fase 5: Patrimônio

> Escrito no início da fase 5 (2026-11-29), revisto na virada para o manual (2026-11-30): investimentos só com retrato e movimentos manuais. Casos de uso em [casos de uso, fase 5](diagramas/casos-de-uso.md#fase-5--especificação-dos-casos-de-uso). Em produção, nesta data, só há contas correntes e cartões: as tabelas novas começam vazias.

### 19.1 PRs e migrations

| PR | Entrega | Migration |
|---|---|---|
| 1 | Este documento e os casos de uso | — |
| 2 (PR 6 da virada) | Investimentos: uma conta `investment` manual por caixinha; retrato de saldo e movimentos manuais (aporte e resgate lançados como transferência, com IR/IOF no movimento); saldo da conta pelo último retrato e os movimentos depois dele; telas Investimentos e caixinha (saldo, mês a mês, aportes × resgates, rendimento, IR/IOF) | `create_investments`: `investment_movement_kind`, `investment_snapshots`, `investment_movements`; `investment_balance_at()`; `get_account_balances` usa o retrato nas contas de investimento; `get_investment_months()`; `create_investment_movement()` e `archive_investment_movement()`; as pontas do aporte e do resgate usam `transfer_id` |
| 3 (PR 7 da virada) | Reservas: cadastro, vínculos com vigência, saldo, progresso e projeção; destinar sobra da mesada (UC-37); reservas e patrimônio (G35) no Início | `create_reserves`: `reserve_share_kind`, `reserves`, `reserve_accounts`, `allowance_allocations`; `reserve_balances_at()` e `get_reserve_months()`; `archive_investment_movement` desfaz as destinações do aporte; o acumulado da mesada desconta as destinações (no back-end) |
| 4 (PR 8 da virada) | Financiamento: contrato (com o acompanhamento começando no meio dele), parcelas com decomposição, data de pagamento e vínculo à despesa, amortizações extras com a transferência, saldo devedor e projeção SAC | `create_financing`: `financing_system`, `financing_prepayment_mode`, `financing_contracts`, `financing_installments`, `financing_prepayments`; `financing_balance_at()`; `get_account_balances` dá o saldo devedor (negativo) na conta do financiamento; `create_financing_prepayment()` e `archive_financing_prepayment()` |

A Reserva Itaú da Josy entra depois, sem PR próprio, como mais uma caixinha manual. Os PRs 2 a 4 vêm depois dos PRs da virada (seção 20).

### 19.2 Tabelas

| Tabela | Colunas e restrições |
|---|---|
| `investment_snapshots` | `account_id` (conta `investment`), `snapshot_date`, `balance_cents` (≥ 0). Único `(account_id, snapshot_date)`: registrar de novo no mesmo dia atualiza (update e, sem linha, insert; sem upsert, 6.3) |
| `investment_movements` | `account_id`, `kind` (`deposit` / `withdrawal` / `adjustment`), `movement_date`, `gross_cents` (> 0; no ajuste, com sinal, ≠ 0), `income_tax_cents` e `iof_cents` (≥ 0, só no resgate, somando menos que o bruto), `net_cents` (coluna gerada: bruto − IR − IOF), `transfer_id` (a transferência entre a conta corrente e a caixinha: obrigatória no aporte e no resgate, nula no ajuste; única), `description` (opcional), `archived_at`. Trigger: retrato e movimento só em conta `investment`, a partir da data do saldo inicial |
| `reserves` | `name` (1–80, único entre as ativas), `description`, `target_cents` e `target_date` (opcionais), `priority`, `archived_at` |
| `reserve_accounts` | `reserve_id`, `account_id` (conta `investment`), `share_kind` (`full` / `amount` / `percent`), `share_value` (centavos no `amount`, centésimos de ponto percentual no `percent`, nulo no `full`), `valid_from`, `valid_to` (nulo = vigente; exclusivo, > `valid_from`). Trigger adiado (`RESERVE_ACCOUNT_INVALID`): só conta `investment`; sem sobreposição de vigência para a mesma reserva e conta; na mesma data, os percentuais (e o integral = 100%) de uma conta somando as reservas não passam de 100%, e o integral não divide a conta com outro vínculo |
| `allowance_allocations` | `user_id`, `reserve_id`, `investment_movement_id` (um aporte ativo, `kind = 'deposit'`, numa conta vinculada à reserva na data do aporte), `amount_cents` (> 0, ≤ o aporte somando as destinações ativas dele), `allocated_on`, `archived_at` (desfazer = arquivar). Trigger adiado: `ALLOWANCE_ALLOCATION_INVALID`. O limite do acumulado e a janela de 60 dias ficam no back-end |
| `financing_contracts` | `account_id` (conta `financing`, única; trigger), `principal_cents`, `contract_date`, `system` (`sac`), `annual_rate_bp` (taxa anual em centésimos de ponto), `term_months`, `initial_balance_cents` (saldo devedor antes da primeira parcela acompanhada), `first_installment_number` (≤ prazo), `first_due_date` |
| `financing_installments` | `contract_id`, `number` (único no contrato), `due_date`, `total_cents`, `amortization_cents`, `interest_cents`, `insurance_cents`, `fees_cents` (check: a soma das partes = total), `paid_on` (paga quando preenchido), `transaction_id` (a despesa do pagamento, opcional, única, só com `paid_on`). Arquivar a despesa ligada limpa `paid_on` e o vínculo (trigger) |
| `financing_prepayments` | `contract_id`, `prepaid_on`, `amount_cents`, `mode` (`reduce_term` / `reduce_installment`), `reported_balance_cents` (saldo devedor informado pela Caixa depois), `transfer_id` (a transferência da conta corrente para a do financiamento, única), `archived_at` |

Todas com auditoria, RLS sem políticas e log (6).

### 19.3 Funções SQL

| Função | Faz |
|---|---|
| `investment_balance_at(p_account_id, p_date)` | Saldo da caixinha no fim do dia (G28): o último retrato até a data (sem retrato, o saldo inicial, que vale desde o início do dia do saldo) mais os movimentos depois dele até a data (aporte + bruto, resgate − bruto, ajuste com sinal) |
| `get_account_balances()` | Conta `investment`: `investment_balance_at(conta, infinity)` (as pontas de aporte e resgate na caixinha não entram); conta `financing` com contrato: −`financing_balance_at(contrato, infinity)` (G33; as pontas da amortização extra não contam de novo); as outras, como hoje |
| `financing_balance_at(p_contract_id, p_date)` | Saldo devedor no fim do dia (G33): inicial − amortizações das parcelas pagas até a data − amortizações extras até a data; nunca negativo |
| `create_financing_prepayment(p_prepayment, p_outgoing, p_incoming)` | Grava a transferência (tipo `transfer`) e a amortização extra, juntas |
| `archive_financing_prepayment(p_id, p_at, p_by)` | Arquiva a amortização extra e a transferência |
| `get_investment_months(p_from, p_to)` | Por conta de investimento ativa e mês (a partir do mês do saldo inicial): saldo no fim do mês anterior e no fim do mês (`investment_balance_at`), aportes, resgates brutos, ajustes, IR, IOF e a data do último retrato dentro do mês. O back-end calcula o rendimento (G29); mês sem retrato fica sem rendimento |
| `create_investment_movement(p_movement, p_outgoing, p_incoming)` | Grava as duas pontas (tipo `investment_deposit` ou `investment_withdrawal`, mesmo `transfer_id`) e o movimento, juntos; no ajuste, só o movimento |
| `archive_investment_movement(p_id, p_at, p_by)` | Arquiva o movimento e as pontas |
| `reserve_balances_at(p_date)` | Por reserva ativa: a soma das partes dos vínculos vigentes na data sobre o saldo de cada conta no fim do dia (`investment_balance_at`): integral = o saldo; percentual = saldo × % (para baixo); por valor = o menor entre o valor e o saldo (G31) |
| `get_reserve_months(p_from, p_to)` | O saldo de cada reserva ativa no fim de cada mês (evolução e projeção, UC-53) |

### 19.4 Regras no back-end

- **Aporte e resgate** (UC-50): o back-end grava numa função SQL a transferência (as duas pontas, como `create_transfer`, tipo `investment_deposit`/`investment_withdrawal`) e o movimento ligado a ela. No resgate, a transferência é pelo líquido. A conta do outro lado é sempre uma conta corrente ativa.
- A conferência das pontas (`check_transaction_integrity`: duas ativas, opostas, mesma data e competência) vale também para `investment_deposit`/`investment_withdrawal`, e `transactions_transfer_id_check` passou a aceitá-los (exigia o vínculo, salvo nos aportes e resgates importados do Open Finance, arquivados na virada e apagados no reset, 21.5; a exceção saiu na limpeza, 21.6).
- A caixinha fica fora da transferência comum e do lançamento de despesa/receita; as pontas do aporte e do resgate não são editadas nem excluídas pela rota de lançamentos.
- **Projeção SAC** (UC-55): parte do saldo depois de todas as parcelas lançadas e das extras; amortização = a maior entre a da última parcela e saldo ÷ parcelas restantes (a extra que reduz o prazo encurta a projeção) ou, se a extra mais recente reduz a parcela ou não há parcela, saldo ÷ parcelas restantes pelo prazo; juros = saldo × ((1 + taxa anual)^(1/12) − 1); seguros e taxas repetem a última parcela. Calculada a cada leitura, não gravada.
- A conta do financiamento fica fora da transferência comum e do lançamento; a rota de transferências não edita nem exclui as pontas da amortização extra (nem as do aporte e do resgate).
- **Patrimônio** (G35): soma dos saldos (`get_account_balances()`) das contas ativas correntes, de benefício, de investimento e de cartão (o saldo do cartão já é −o que se deve, inclusive parcelas futuras). O financiamento entra pelo saldo da conta (−o saldo devedor).
- **Projeção da reserva** (UC-53): (saldo do mês atual − saldo de 6 meses atrás) ÷ meses; meses até o alvo = (alvo − saldo) ÷ ritmo, para cima.

### 19.5 Testes pgTAP novos

- `119_investments` (o 118 ficou com os cartões): retrato único por conta e dia e só em conta de investimento; líquido = bruto − IR − IOF; saldo da conta corrente com as pontas; saldo da caixinha pelo retrato e pelo ajuste depois dele; meses com e sem retrato; excluir arquiva as pontas; pontas opostas.
- `120_reserves`: vigência sem sobreposição; integral não divide a conta; soma de percentuais até 100%; só conta de investimento; saldo da reserva na data (integral, percentual e valor limitado ao saldo) e mês a mês; destinação até o aporte.
- `121_financing`: contrato só em conta de financiamento; partes da parcela = total; número único; saldo devedor (G33) com parcelas pagas e amortização extra; saldo da conta e da conta corrente; excluir a extra arquiva a transferência.

## 20. Virada para o manual

> Escrito em 2026-11-30, quando o casal abandonou o Open Finance ([especificação, seção 6](../especificacao.md#6-integração-open-finance-abandonada-em-2026-11-30)). Casos de uso em [casos de uso, virada para o manual](diagramas/casos-de-uso.md#virada-para-o-manual--especificação-2026-11-30). As migrations antigas não mudam: tudo é feito por **migrations novas**.

### 20.1 PRs

| PR | Entrega | Banco |
|---|---|---|
| 1 | Docs (este texto, especificação 0.7, casos de uso, guias) | — |
| 2 | Remover a integração do código (Pluggy, cifra, `ENCRYPTION_KEY`, cron de sincronização, telas) | — |
| 3 | Remover do código o que só servia aos importados: "A revisar", regras, casamentos, "A classificar", aviso `review_pending`, sugestões de reembolso; pergunta da conta da casa no formulário | — |
| 4 | Limpeza do banco e dos dados de produção | `drop_open_finance` (20.2 e 20.3) |
| 5 | Cartões manuais: dias de fechamento e vencimento, fatura calculada, compra parcelada | `manual_cards` (20.4) |

### 20.2 Dados de produção (PR 4)

Antes da migration, conferir em produção **só contagens**: contas por origem, transações por origem e status, `card_bills`, `rules` e avisos abertos. Depois:

- transações com `source = 'open_finance'` são **arquivadas** (`archived_at`, com o log de auditoria, P3). Foram 120 (a estimativa antes da contagem era ~5); o que valia a pena é relançado à mão;
- contas `open_finance` viram manuais: `connection_id` e `external_id` nulos antes de as colunas saírem;
- o Davi confere o **saldo inicial** de cada conta (e a data) e lança novembro à mão. (Superado pelo reset de 2026-12-01, seção 21.5: as contas saíram e são criadas de novo à mão.)

### 20.3 O que sai do banco (PR 4)

| Tipo | Itens |
|---|---|
| Tabelas | `provider_credentials`, `open_finance_connections`, `sync_runs`, `match_dismissals`, `rules`, `refund_dismissals` |
| Funções | `upsert_open_finance_transactions`, `upsert_card_bills`, `classify_imported_transaction`, `find_match_suggestions`, `accept_match`, `get_unclassified_totals`, `find_refund_suggestions`, `move_opening_balance`, `private.check_account_connection_owner` e o trigger dela |
| Colunas de `accounts` | `source`, `connection_id`, `external_id` |
| Colunas de `transactions` | `source`, `external_id`, `bank_status`, `review_status`, `counterparty`, `provider_category`, `provider_category_id`, `operation_type`. `original_description` ficou nesta etapa e saiu na limpeza de 2026-12-01 (21.6) |
| Índices e checks | os ligados às colunas acima (ex.: único `(source, external_id)`, índice de `review_status`) |
| Enums | `transaction_source`, `bank_status`, `review_status`, `sync_status`, `connection_status`, `account_source` |

- Valores órfãos de `notification_type` (`review_pending`) ficam sem uso: o Postgres não remove valor de enum sem recriar o tipo, e não vale o risco.
- Os avisos `review_pending` são **apagados** (registros de sistema, sem auditoria).
- `occurrence_dismissals` **fica**: guarda o "Não" da pergunta "Isto paga [conta]?" do formulário (UC-32).

**Redefinidas sem os filtros de importação** (`bank_status <> 'canceled'`, `review_status`, `source`): `list_transactions`, `get_month_totals`, `get_account_balances`, `get_allowance_spending`, `check_transaction_integrity` (itens voltam a ser obrigatórios em toda despesa/receita), `create_transaction_with_items`, `update_transaction_with_items`, `create_transfer`, `find_occurrence_suggestions` e o trigger `transactions_reopen_occurrences`.

**Testes pgTAP**: saíram `106`, `107`, `108` e `118` (conexões, sincronização, caixa de entrada e recuo do saldo inicial); o número `118` foi reaproveitado pelo `118_card_months` (20.4); `109`, `110` e `115` passaram a usar linhas manuais; `002_audit` sem as tabelas removidas. Depois, `npm run db:types`.

### 20.4 Cartões manuais (PR 5)

Migration `manual_cards`:

- `accounts.closing_day` e `accounts.due_day` (`smallint`, 1–31, opcionais). Check: os dois juntos, e só no cartão. Sem eles, o cartão não tem faturas calculadas.
- **Sem tabela de faturas.** `card_bills` sai junto com `transactions.card_bill_id`.
- **Competência** de uma compra no cartão = mês do vencimento da fatura em que ela cai (`cardBillMonth` no pacote compartilhado, usada pelo formulário e pelo lançamento rápido).
- **Compra parcelada**: continua com `installment_number`, `installment_count` e `purchase_date`, e ganha `installment_group_id` (seção 20.6): as parcelas de uma compra são as que têm o mesmo identificador. O back-end cria as N parcelas ao lançar (`installmentCount` no corpo), com o valor dividido (o resto na primeira) e os itens e partes proporcionais; editar os itens de uma parcela propaga às outras, na proporção.

| Função | Faz |
|---|---|
| `get_card_months(p_account_id)` | Por competência: compras menos estornos (positivo = devido) e pagamentos (as transferências que entram no cartão; até a 21.6 contava também o `card_bill_payment` legado). O back-end calcula fechamento, vencimento, quanto de cada fatura foi pago (os pagamentos quitam as mais antigas primeiro) e o status |

- O aviso `card_bill_due_soon` (UC-38) usa as faturas calculadas; a `reference_key` é o cartão + o mês da fatura.
- O patrimônio (G35, fase 5) subtrai o que falta pagar nas faturas (pelo saldo do cartão).
- **Testes**: pgTAP `118_card_months` (soma por competência, pagamentos, arquivados fora, dias só no cartão); unitários do ciclo (`card-cycle`), das faturas (`card-bills`) e do parcelamento (`installments`); e2e `cards`.

### 20.5 Fatura x competência no cartão

Migration `card_bill_month`:

- `transactions.bill_month` (`date`, dia 1, nulo fora do cartão): a **fatura** do lançamento (mês do vencimento). Os lançamentos de cartão existentes ficaram com `bill_month = reference_month`.
- `users.card_competence` (enum `due_month` | `month_before_due`, padrão `due_month`): em que mês as compras dos cartões da pessoa contam.
- Trigger `transactions_derive_card_competence` (antes de inserir ou mudar conta, fatura ou competência): no cartão, sem `bill_month` usa a competência mandada como fatura; a `reference_month` passa a ser a fatura, ou o mês anterior quando o dono escolheu `month_before_due` (o cartão do casal fica no mês do vencimento). Fora do cartão, `bill_month` fica nulo.
- `set_card_competence(p_user_id, p_mode, p_at)`: grava a escolha e recalcula a competência dos lançamentos dos cartões da pessoa, numa transação só.
- `get_card_months` passa a agrupar por `bill_month`; `update_transaction_with_items` grava `bill_month`.
- **Testes**: pgTAP `132_card_bill_month`; e2e `card-competence`.

## 21. Fase 6: relatórios e refinamentos

> Escrito no início da fase 6 (2026-11-30). Casos de uso em [casos de uso, fase 6](diagramas/casos-de-uso.md#fase-6--especificação-dos-casos-de-uso).

### 21.1 PRs

| PR | Entrega | Banco |
|---|---|---|
| 9 | Este documento e os casos de uso | — |
| 10 | Relatórios (UC-61): despesas por categoria, evolução e receitas por fonte, com período e filtros de pessoa e conta | `get_report_totals(p_from, p_to)` |
| 11 | CSV dos lançamentos (UC-62), gerado no back-end com os filtros da lista | — (usa `list_transactions`) |
| 12 | Histórico no registro (UC-63) | `get_record_history(p_targets, p_limit)` |
| 13 | Início com as faturas de cartão (UC-60), aviso `investment_snapshot_missing` (UC-64) e PWA | valor novo em `notification_type` (`add_snapshot_notice`) |
| 14 | Reset da produção para o estado de instalação (21.5) | `reset_to_fresh` |
| 15 | Pente fino: o que sobrou da importação (21.6) | `cleanup_leftovers` |
| 16 | Interface com DaisyUI e aparência por usuário (UC-65, 21.7) | colunas `theme_*` em `users` (`add_user_appearance`) |
| 17–18 | Passes do unslop nas telas (só front-end) | — |

### 21.2 Funções

| Função | Faz |
|---|---|
| `get_report_totals(p_from, p_to)` | Como `get_month_totals` (G36: a parte do casal, líquida de divisões, reembolsos e baixas; excedente de reembolso como receita), mas para um intervalo de competências e com o mês, a conta e o dono em cada linha. A privacidade (G37) e os filtros (G38) ficam no back-end |
| `get_record_history(p_targets, p_limit)` | Linhas do `audit_logs` dos alvos, do mais recente ao mais antigo (até `p_limit`, padrão 200): cada alvo é `{ table_name, id }` (o próprio registro, pelo índice `(table_name, record_id)`) ou `{ table_name, parent, id }` (os filhos cuja coluna `parent`, no estado novo ou no antigo, vale o id: os itens do lançamento, mesmo os já excluídos) |

### 21.3 Regras no back-end

- **Relatórios**: agrupam as linhas de `get_report_totals` por categoria, subcategoria e mês; a mesada (e a receita privada) do outro vira uma linha por mês, sem conta, e some quando o filtro é uma conta (G37). Meses sem lançamento entram com zero.
- **CSV**: percorre `list_transactions` com os filtros da lista (já com a privacidade), uma linha por item; `;`, vírgula decimal, UTF-8 com BOM.
- **Aviso de retrato** (UC-64): no job diário, no último dia do mês, uma referência por caixinha e mês (`{conta}:{AAAA-MM}`) para cada caixinha ativa sem retrato no mês; resolve quando aparece um retrato no mês (o do mês anterior fica aberto até o dia 5).
- **Histórico**: só tabelas de uma lista fechada (`transactions` com `transaction_items`, `accounts`, `reserves` com `reserve_accounts`, `investment_movements`, `investment_snapshots`, `financing_contracts` com parcelas e amortizações extras); antes de ler, o serviço confere que a pessoa vê o registro. Os nomes de quem alterou vêm de `users`; as colunas omitidas do log (6) continuam fora.

### 21.4 Testes pgTAP novos

- `123_record_history`: o registro e os filhos (inclusive o excluído) na ordem; o limite; só a tabela pedida.
- `122_report_totals`: intervalo de competências; parte do casal líquida (divisão, reembolso, baixa); arquivados e transferências fora; conta e dono em cada linha.

### 21.5 Reset da produção (2026-12-01)

A pedido do Davi, a migration `reset_to_fresh` volta os dados ao estado de instalação, para o casal começar como usuários novos:

- **Ficam**: os dois usuários (mesmo e-mail e senha) e a carga inicial (categorias, subcategorias e instituições com `created_by` nulo; em produção não tinham sido editadas).
- **Saem** (`TRUNCATE ... RESTART IDENTITY`): contas, lançamentos (inclusive os 120 importados do Pluggy, arquivados na virada), itens, anexos, compromissos, orçamento, mesadas, pessoas, divisões, reembolsos, baixas, investimentos, reservas, destinações, financiamento, avisos e preferências, tokens de sessão e de redefinição, tentativas de login, as categorias e instituições criadas pelas pessoas e, por último, o `audit_logs`.
- O `TRUNCATE` não dispara os triggers de auditoria (são por linha) e recusa se faltar na lista uma tabela que referencia outra truncada. Num banco novo (CI, restauração de backup posterior) não faz nada.
- O estado anterior fica no backup: o diário de 30/11 (30 dias) e, se o merge for depois do backup do dia 1º, o mensal de 2026-12 (para sempre). Restaurar é pelo fluxo de restauração do backup.

### 21.6 Limpeza do pente fino (2026-12-01)

Migration `cleanup_leftovers`, decidida pelo Davi depois do reset. Tira o que só existia por causa da importação:

- **Enum órfão**: `rule_direction` (a tabela `rules` saiu na seção 20).
- **`transactions.original_description`**: sai. Guardava o texto do banco; no manual é sempre a própria descrição. A API e o modelo não têm mais `originalDescription`.
- **`people.document`** (CPF/CNPJ): sai. Servia às sugestões de reembolso, que saíram na virada. A tela Pessoas não tem mais o campo.
- **`transactions_transfer_id_check`** recriado: `transfer`, `investment_deposit` e `investment_withdrawal` têm sempre o `transfer_id`, e os outros tipos nunca. Sai a exceção dos aportes importados arquivados (`or archived_at is not null`, apagados no reset) e sai o `card_bill_payment` da lista.
- **`transactions_type_not_legacy_check`**: nenhum lançamento novo usa `card_bill_payment`. O valor fica no enum (o Postgres não remove valor de enum). O pagamento da fatura é uma transferência comum (`transfer`) para o cartão.
- **`get_card_months`** redefinida: os pagamentos do cartão são só as pontas de `transfer` que entram nele.
- **`private.check_transaction_integrity`**: só o comentário muda (não fala mais dos importados).

### 21.7 Aparência por usuário (2026-12-01)

Migration `add_user_appearance`. Cada usuário escolhe o tema do DaisyUI em Configurações › Aparência (UC-65):

- **`users.theme_mode`** (`auto` ou `fixed`, check `users_theme_mode_check`, padrão `auto`).
- **`users.theme_light`** e **`users.theme_dark`** (padrão `light` e `dark`): os temas do modo automático, um para o sistema claro e outro para o escuro.
- **`users.theme_fixed`** (padrão `light`): o tema do modo fixo.
- O nome do tema fica como texto (só não pode ser vazio). Quem valida é o back-end, contra a lista gerada do pacote (`DAISY_THEME_NAMES`), para um tema novo do DaisyUI não pedir migration.
- Rotas `GET` e `PUT /users/me/appearance`; tema inexistente → `VALIDATION_FAILED`.
- Teste pgTAP `124_user_appearance` (padrão e checks).

### 20.6 Identificador da compra parcelada

Até aqui as parcelas de uma compra eram reconhecidas por cartão + data da compra + nº de parcelas. Duas compras diferentes com essa mesma combinação (ex.: duas compras 3x no mesmo dia, no mesmo cartão) viravam uma só, e editar os itens de uma copiava a subcategoria e as partes para a outra.

- `transactions.installment_group_id` (uuid): o mesmo em todas as parcelas da compra, igual ao id da primeira parcela. Obrigatório quando há `installment_count` e nulo fora de parcelamento (check `transactions_installment_group_check`).
- A cópia dos itens ao editar uma parcela vale só para as parcelas com o mesmo identificador.
- Parcelas já existentes: o identificador saiu de cartão + data da compra + nº de parcelas + descrição (a edição de uma parcela não muda a descrição das outras), com o id da parcela de menor número.
