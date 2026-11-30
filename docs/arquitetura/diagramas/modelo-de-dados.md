# Modelo de dados (ER)

> Rascunho · 2026-11-16 · Convenções em [04 — Banco de dados](../04-banco-de-dados.md) · Lista completa em [especificação, 8.1](../../especificacao.md#81-tabelas-principais).
> **Omitidas em todos os diagramas:** `created_at`, `created_by`, `updated_at`, `updated_by` (existem em todas as tabelas de negócio, ver 04 §4.3).
> **Modelo completo (todas as fases).** Cada fase cria só as colunas que usa; o que a fase 1 cria está em [04, 14.3](../04-banco-de-dados.md#143-tabelas).
> **Virada para o manual (2026-11-30):** saíram as tabelas e colunas do Open Finance, as regras e as faturas importadas ([04, seção 20](../04-banco-de-dados.md#20-virada-para-o-manual)). As faturas de cartão são calculadas, sem tabela.
> Notação: `||--o{` = um para muitos · `|o--o{` = FK opcional · `PK`/`FK`/`UK` = chave primária, estrangeira, única.

## 1. Usuários e autenticação

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "tem"
    users ||--o{ password_reset_tokens : "tem"

    users {
        uuid id PK
        text name
        text email UK
        text hashed_password "omitida do audit_log"
        timestamptz archived_at
    }
    refresh_tokens {
        uuid id PK
        uuid user_id FK
        text hashed_token UK "SHA-256"
        timestamptz expires_at
        timestamptz revoked_at
    }
    password_reset_tokens {
        uuid id PK
        uuid user_id FK
        text hashed_token UK "SHA-256"
        timestamptz expires_at
        timestamptz used_at
    }
```

## 2. Contas

```mermaid
erDiagram
    users |o--o{ accounts : "dono (null = casal)"
    institutions ||--o{ accounts : ""

    institutions {
        uuid id PK
        text name
        timestamptz archived_at
    }
    accounts {
        uuid id PK
        uuid owner_id FK
        uuid institution_id FK
        account_type type "checking, credit_card, investment, benefit, financing"
        text nickname
        bigint opening_balance_cents
        date opening_balance_date
        smallint closing_day "só cartão: dia de fechamento"
        smallint due_day "só cartão: dia de vencimento"
        timestamptz archived_at
    }
```

## 3. Transações, categorias e terceiros

```mermaid
erDiagram
    accounts ||--o{ transactions : ""
    transactions ||--|{ transaction_items : "dividida em"
    subcategories ||--o{ transaction_items : "classifica"
    categories ||--o{ subcategories : ""
    transaction_items ||--o{ split_shares : "rateio"
    people ||--o{ split_shares : "deve"
    transactions ||--o{ refund_links : "reembolso recebido"
    split_shares |o--o{ refund_links : "quita"
    transaction_items |o--o{ refund_links : "estorno sem pessoa"
    split_shares ||--o{ refund_write_offs : "perdoa"
    transactions ||--o{ attachments : "comprovantes"

    categories {
        uuid id PK
        category_kind kind "expense, income"
        text name "UK(kind, lower(name)) entre ativos"
        int sort_order
        timestamptz archived_at
    }
    subcategories {
        uuid id PK
        uuid category_id FK
        text name "UK(category_id, lower(name)) entre ativos"
        boolean is_private "mesada (P2)"
        boolean is_essential "modo emergência"
        int sort_order
        timestamptz archived_at
    }
    transactions {
        uuid id PK
        uuid account_id FK
        date transaction_date
        date reference_month "dia 1"
        bigint amount_cents "negativo = saída"
        transaction_type type
        text description
        uuid transfer_id "par da transferência; também pagamento de fatura e aporte/resgate"
        uuid installment_group_id "parcelas criadas juntas (compra parcelada)"
        int installment_number
        int installment_count
        date purchase_date "data da compra parcelada"
        timestamptz archived_at "excluída (G4)"
    }
    transaction_items {
        uuid id PK
        uuid transaction_id FK
        uuid subcategory_id FK
        bigint amount_cents
        text notes
    }
    people {
        uuid id PK
        text name
        text pix_key
        timestamptz archived_at
    }
    split_shares {
        uuid id PK
        uuid transaction_item_id FK
        uuid person_id FK
        bigint expected_amount_cents
    }
    refund_links {
        uuid id PK
        uuid refund_transaction_id FK
        uuid split_share_id FK "ou"
        uuid transaction_item_id FK "ou"
        bigint amount_cents
    }
    refund_write_offs {
        uuid id PK
        uuid split_share_id FK
        bigint amount_cents
        uuid target_subcategory_id FK
        text reason
    }
    attachments {
        uuid id PK
        uuid transaction_id FK
        text storage_path
        text file_name
        text mime_type
        int size_bytes
        timestamptz archived_at
    }
```

## 4. Planejamento: compromissos, orçamento e mesada

```mermaid
erDiagram
    subcategories ||--o{ commitments : ""
    users |o--o{ commitments : "quem paga"
    accounts |o--o{ commitments : "conta padrão"
    commitments ||--|{ commitment_amounts : "valor com vigência"
    commitments ||--o{ commitment_occurrences : "por mês"
    transactions |o--o| commitment_occurrences : "pagamento"
    categories |o--o{ budget_lines : ""
    subcategories |o--o{ budget_lines : ""
    budget_lines ||--o{ budget_month_overrides : ""
    budget_months ||--o{ budget_month_overrides : "mês"
    users ||--o{ allowances : ""
    users ||--o{ allowance_allocations : ""
    reserves |o--o{ allowance_allocations : "sobra vai para"

    commitments {
        uuid id PK
        text name
        commitment_kind kind
        uuid subcategory_id FK
        text recurrence
        int due_day
        amount_type amount_type "fixed, variable"
        uuid payer_id FK
        uuid default_account_id FK
        payment_method payment_method
        boolean is_essential
        int reminder_days_before
        timestamptz archived_at
    }
    commitment_amounts {
        uuid id PK
        uuid commitment_id FK
        bigint amount_cents
        date valid_from
    }
    commitment_occurrences {
        uuid id PK
        uuid commitment_id FK
        date reference_month
        date due_date
        bigint expected_amount_cents
        occurrence_status status
        uuid transaction_id FK
    }
    budget_lines {
        uuid id PK
        uuid category_id FK "ou"
        uuid subcategory_id FK "ou"
        bigint amount_cents
        boolean is_essential
        date valid_from
    }
    budget_months {
        uuid id PK
        date reference_month UK
        budget_mode mode "normal, emergency"
    }
    budget_month_overrides {
        uuid id PK
        date reference_month
        uuid budget_line_id FK
        bigint amount_cents
    }
    allowances {
        uuid id PK
        uuid user_id FK
        allowance_kind kind "basic, extra"
        bigint amount_cents
        date valid_from
    }
    allowance_allocations {
        uuid id PK
        uuid user_id FK
        date reference_month
        bigint amount_cents
        uuid reserve_id FK
        uuid transaction_id FK
    }
```

## 5. Patrimônio: saldos, investimentos, reservas e financiamento

```mermaid
erDiagram
    accounts ||--o{ balance_snapshots : ""
    accounts ||--o{ investment_movements : ""
    transactions |o--o| investment_movements : "origem"
    reserves ||--o{ reserve_accounts : ""
    accounts ||--o{ reserve_accounts : "compõe"
    accounts ||--|| financings : "conta do tipo financing"
    financings ||--|{ financing_installments : ""
    financings ||--o{ financing_prepayments : "amortizações"
    transactions |o--o| financing_installments : "pagamento"
    transactions |o--o| financing_prepayments : "pagamento"

    balance_snapshots {
        uuid id PK
        uuid account_id FK
        date snapshot_date "UK(account_id, snapshot_date)"
        bigint balance_cents "informado à mão"
    }
    investment_movements {
        uuid id PK
        uuid account_id FK
        uuid transaction_id FK
        movement_type type "deposit, withdrawal, adjustment"
        date movement_date
        bigint gross_amount_cents
        bigint income_tax_cents
        bigint iof_cents
        bigint net_amount_cents
    }
    reserves {
        uuid id PK
        text name
        text description
        bigint target_amount_cents
        date target_date
        int priority
        timestamptz archived_at
    }
    reserve_accounts {
        uuid id PK
        uuid reserve_id FK
        uuid account_id FK
        reserve_mode mode "full, percentage, fixed_amount"
        numeric parameter
        date valid_from
        date valid_until
    }
    financings {
        uuid id PK
        uuid account_id FK
        text contract_number
        bigint financed_amount_cents
        date contract_date
        text system "SAC"
        numeric annual_rate
        int term_months
        bigint opening_balance_cents
    }
    financing_installments {
        uuid id PK
        uuid financing_id FK
        int number "UK(financing_id, number)"
        date due_date
        bigint principal_cents
        bigint interest_cents
        bigint insurance_cents
        bigint fees_cents
        bigint total_cents
        installment_status status
        uuid transaction_id FK
    }
    financing_prepayments {
        uuid id PK
        uuid financing_id FK
        date prepayment_date
        bigint amount_cents
        prepayment_mode mode "reduce_term, reduce_installment"
        bigint balance_after_cents
        uuid transaction_id FK
    }
```

## 6. Sistema: notificações e auditoria

```mermaid
erDiagram
    users ||--o{ notifications : "recebe"
    users |o--o{ audit_logs : "autor"

    notifications {
        uuid id PK
        uuid user_id FK
        notification_type type
        text title
        text body
        jsonb reference
        timestamptz read_at
    }
    audit_logs {
        bigint id PK "identity, gerado pelo trigger"
        text table_name
        text record_id
        text operation "insert, update, delete"
        uuid user_id FK
        timestamptz occurred_at
        jsonb old_data
        jsonb new_data
    }
```
