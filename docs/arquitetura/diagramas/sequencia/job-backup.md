# Jobs de backup e teste de restauração

Workflows do GitHub Actions (não passam pela API). Detalhes em [04 — Banco de dados, seção 13](../../04-banco-de-dados.md#13-backup-e-restauração).

## `backup.yml` — diário

```mermaid
sequenceDiagram
    autonumber
    participant GH as GitHub Actions
    participant DB as Supabase Postgres
    participant ST as Supabase Storage
    participant BR as financeiro-backups (releases)

    GH->>DB: supabase link · supabase db dump --remote (--role-only / schema / --data-only --schema public)
    DB-->>GH: roles.sql, schema.sql, data.sql
    GH->>ST: scripts/backup/download-storage.mjs baixa o bucket attachments
    ST-->>GH: arquivos
    GH->>GH: scripts/backup/manifest.mjs create (última migration, linhas por tabela contadas no data.sql, nº de arquivos)
    GH->>GH: tar + zstd · scripts/backup/age-file.mjs encrypt (chave pública)
    GH->>BR: cria release daily-AAAA-MM-DD com o .age (resumo do manifesto nas notas)
    opt dia 1 do mês
        GH->>BR: cria release monthly-AAAA-MM
    end
    GH->>BR: apaga daily-* com mais de 30 dias (e a tag)
    Note over GH: falha em qualquer passo → e-mail do GitHub
```

## `backup-restore-test.yml` — mensal (dia 2) e manual

```mermaid
sequenceDiagram
    autonumber
    participant GH as GitHub Actions
    participant BR as financeiro-backups (releases)
    participant L as Supabase local (no runner)

    GH->>BR: baixa a release mais recente
    GH->>GH: scripts/backup/age-file.mjs decrypt (chave privada em secret) e extrai
    GH->>L: supabase start
    GH->>L: supabase db reset --version <versão do manifesto> --no-seed (as nossas migrations)
    GH->>L: psql --single-transaction: SET session_replication_role = replica + data.sql
    GH->>GH: scripts/backup/manifest.mjs verify (linhas por tabela e nº de arquivos)
    GH->>L: supabase test db (pgTAP: RLS, grants e auditoria no banco restaurado)
    alt tudo confere
        GH->>GH: sucesso
    else diverge ou um teste falha
        GH->>GH: falha → e-mail do GitHub
    end
    GH->>L: supabase stop --no-backup
```

O `roles.sql` e o `schema.sql` vão no backup só como referência: a estrutura vem das migrations ([04, 13.4](../../04-banco-de-dados.md#134-backup-restore-testyml-dia-2-de-cada-mês-e-manual)).
