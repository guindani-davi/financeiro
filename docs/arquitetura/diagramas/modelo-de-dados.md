# Modelo de dados (ER)

> Vigente · 2026-11-16 · atualizado em 2026-12-01 · Convenções em [04 — Banco de dados](../04-banco-de-dados.md) · Lista completa em [especificação, 8.1](../../especificacao.md#81-tabelas-principais).
> **Omitidas em todos os diagramas:** `created_at`, `created_by`, `updated_at`, `updated_by` (existem em todas as tabelas, menos `notifications`, `login_attempts` e `audit_logs`; ver 04 §4.3).
> **Modelo completo (todas as fases).** Cada fase cria só as colunas que usa; o que a fase 1 cria está em [04, 14.3](../04-banco-de-dados.md#143-tabelas).
> **Virada para o manual (2026-11-30):** saíram as tabelas e colunas do Open Finance, as regras e as faturas importadas ([04, seção 20](../04-banco-de-dados.md#20-virada-para-o-manual)). As faturas de cartão são calculadas, sem tabela. Na limpeza de 2026-12-01 saíram `transactions.original_description` e `people.document` ([04, seção 21.6](../04-banco-de-dados.md#216-limpeza-do-pente-fino-2026-12-01)).
> Fonte da verdade: as migrations em `supabase/migrations` (o estado depois da última).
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
        text theme_mode "auto | fixed"
        text theme_light "tema do DaisyUI (sistema claro)"
        text theme_dark "tema do DaisyUI (sistema escuro)"
        text theme_fixed "tema do DaisyUI (modo fixo)"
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
    transactions ||--o{ transaction_items : "dividida em"
    subcategories ||--o{ transaction_items : "classifica"
    categories ||--o{ subcategories : ""
    transaction_items ||--o{ split_shares : "rateio"
    people ||--o{ split_shares : "deve"
    transactions ||--o{ refund_links : "reembolso recebido"
    split_shares |o--o{ refund_links : "quita (share)"
    transaction_items |o--o{ refund_links : "estorno sem pessoa (item)"
    people |o--o{ refund_links : "crédito (credit)"
    subcategories |o--o{ refund_links : "excedente como receita (income)"
    split_shares ||--o{ refund_write_offs : "baixa"
    subcategories ||--o{ refund_write_offs : "despesa do casal"
    transactions ||--o{ attachments : "comprovantes"

    categories {
        uuid id PK
        category_kind kind "expense, income"
        text name "UK(kind, lower(name)) entre ativas"
        int sort_order
        timestamptz archived_at
    }
    subcategories {
        uuid id PK
        uuid category_id FK
        text name "UK(category_id, lower(name)) entre ativas"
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
        transaction_type type "expense, income, transfer, adjustment, refund, investment_deposit, investment_withdrawal (card_bill_payment: legado, recusado)"
        text description
        uuid transfer_id "liga as pontas: transferência (inclui pagamento de fatura e amortização extra), aporte e resgate"
        smallint installment_number "parcela n (compra parcelada)"
        smallint installment_count "de N"
        date purchase_date "data da compra parcelada"
        uuid installment_group_id "parcelas da mesma compra"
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
        text name "UK(lower(name)) entre ativas"
        text pix_key
        text notes
        timestamptz archived_at
    }
    split_shares {
        uuid id PK
        uuid transaction_item_id FK
        uuid person_id FK
        bigint expected_amount_cents "UK(transaction_item_id, person_id)"
    }
    refund_links {
        uuid id PK
        uuid refund_transaction_id FK
        refund_link_kind kind "share, item, credit, income"
        uuid split_share_id FK "em share"
        uuid transaction_item_id FK "em item"
        uuid person_id FK "em credit"
        uuid income_subcategory_id FK "em income"
        bigint amount_cents
    }
    refund_write_offs {
        uuid id PK
        uuid split_share_id FK
        bigint amount_cents
        uuid subcategory_id FK "despesa, não privada"
        date reference_month
        text reason
        timestamptz archived_at "desfazer = arquivar"
    }
    attachments {
        uuid id PK
        uuid transaction_id FK
        text storage_path UK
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
    users |o--o{ commitments : "quem paga (null = casal)"
    accounts |o--o{ commitments : "conta habitual"
    commitments ||--o{ commitment_amounts : "valor com vigência"
    commitments ||--o{ commitment_occurrences : "por mês"
    transactions |o--o| commitment_occurrences : "pagamento"
    users ||--o{ occurrence_dismissals : "respondeu Não"
    commitment_occurrences ||--o{ occurrence_dismissals : ""
    transactions ||--o{ occurrence_dismissals : ""
    categories ||--o{ budget_lines : ""
    categories ||--o{ budget_month_overrides : ""
    users ||--o{ allowances : ""

    commitments {
        uuid id PK
        text name "UK(lower(name)) entre ativos"
        category_kind kind "expense, income"
        uuid subcategory_id FK "não privada"
        commitment_recurrence recurrence "monthly"
        smallint due_day
        commitment_amount_type amount_type "fixed, estimated, monthly_input"
        uuid payer_id FK
        uuid default_account_id FK
        payment_method payment_method "boleto, pix, card, auto_debit, other"
        boolean is_essential
        smallint reminder_days_before
        date start_month "dia 1"
        timestamptz archived_at
    }
    commitment_amounts {
        uuid id PK
        uuid commitment_id FK
        bigint amount_cents
        date valid_from "UK(commitment_id, valid_from)"
    }
    commitment_occurrences {
        uuid id PK
        uuid commitment_id FK
        date reference_month "UK(commitment_id, reference_month)"
        date due_date
        bigint expected_amount_cents "null = a informar"
        boolean is_amount_manual "previsto digitado na ocorrência"
        occurrence_status status "expected, settled, skipped"
        uuid transaction_id FK "único"
        text notes
    }
    occurrence_dismissals {
        uuid id PK
        uuid user_id FK
        uuid occurrence_id FK
        uuid transaction_id FK
        timestamptz dismissed_at
    }
    budget_lines {
        uuid id PK
        uuid category_id FK "de despesa, fora da mesada"
        bigint amount_cents "null nos dois = linha encerrada"
        bigint emergency_amount_cents
        date valid_from "UK(category_id, valid_from)"
    }
    budget_month_overrides {
        uuid id PK
        date reference_month "UK(reference_month, category_id)"
        uuid category_id FK
        bigint amount_cents
        bigint emergency_amount_cents
    }
    budget_months {
        uuid id PK
        date reference_month UK
        budget_mode mode "normal, emergency"
    }
    allowances {
        uuid id PK
        uuid user_id FK
        allowance_kind kind "basic, extra"
        bigint amount_cents
        date valid_from "UK(user_id, kind, valid_from)"
    }
```

## 5. Patrimônio: investimentos, reservas e financiamento

```mermaid
erDiagram
    accounts ||--o{ investment_snapshots : "caixinha"
    accounts ||--o{ investment_movements : "caixinha"
    transactions }o--o| investment_movements : "pontas (mesmo transfer_id)"
    reserves ||--o{ reserve_accounts : ""
    accounts ||--o{ reserve_accounts : "compõe"
    users ||--o{ allowance_allocations : "destinou"
    reserves ||--o{ allowance_allocations : "sobra da mesada vai para"
    investment_movements ||--o{ allowance_allocations : "aporte real"
    accounts ||--o| financing_contracts : "conta do tipo financing"
    financing_contracts ||--o{ financing_installments : ""
    financing_contracts ||--o{ financing_prepayments : "amortizações extras"
    transactions |o--o| financing_installments : "despesa do pagamento"
    transactions }o--o| financing_prepayments : "pontas (mesmo transfer_id)"

    investment_snapshots {
        uuid id PK
        uuid account_id FK
        date snapshot_date "UK(account_id, snapshot_date)"
        bigint balance_cents "informado à mão"
    }
    investment_movements {
        uuid id PK
        uuid account_id FK
        investment_movement_kind kind "deposit, withdrawal, adjustment"
        date movement_date
        bigint gross_cents "no ajuste, com sinal"
        bigint income_tax_cents "só no resgate"
        bigint iof_cents "só no resgate"
        bigint net_cents "gerada: bruto - IR - IOF"
        uuid transfer_id "pontas do aporte ou resgate; nulo no ajuste"
        text description
        timestamptz archived_at
    }
    reserves {
        uuid id PK
        text name "UK entre ativas"
        text description
        bigint target_cents
        date target_date
        smallint priority "0 = mais importante"
        timestamptz archived_at
    }
    reserve_accounts {
        uuid id PK
        uuid reserve_id FK
        uuid account_id FK "conta investment"
        reserve_share_kind share_kind "full, amount, percent"
        bigint share_value "centavos (amount), centésimos de ponto (percent), nulo (full)"
        date valid_from
        date valid_to "exclusivo; nulo = vigente"
    }
    allowance_allocations {
        uuid id PK
        uuid user_id FK
        uuid reserve_id FK
        uuid investment_movement_id FK "um aporte (deposit)"
        bigint amount_cents
        date allocated_on
        timestamptz archived_at "desfazer = arquivar"
    }
    financing_contracts {
        uuid id PK
        uuid account_id FK "única"
        bigint principal_cents
        date contract_date
        financing_system system "sac"
        int annual_rate_bp "centésimos de ponto percentual"
        int term_months
        bigint initial_balance_cents "antes da primeira parcela acompanhada"
        int first_installment_number
        date first_due_date
    }
    financing_installments {
        uuid id PK
        uuid contract_id FK
        int number "UK(contract_id, number)"
        date due_date
        bigint total_cents "= soma das partes"
        bigint amortization_cents
        bigint interest_cents
        bigint insurance_cents
        bigint fees_cents
        date paid_on "paga quando preenchido"
        uuid transaction_id FK "único"
    }
    financing_prepayments {
        uuid id PK
        uuid contract_id FK
        date prepaid_on
        bigint amount_cents
        financing_prepayment_mode mode "reduce_term, reduce_installment"
        bigint reported_balance_cents "saldo informado pela Caixa"
        uuid transfer_id "transferência da conta corrente"
        timestamptz archived_at
    }
```

## 6. Sistema: avisos, auditoria e logins

`notifications`, `login_attempts` e `audit_logs` não têm colunas de auditoria (são registros de sistema).

```mermaid
erDiagram
    users ||--o{ notifications : "recebe"
    users ||--o{ notification_preferences : "e-mail por tipo"
    users |o--o{ audit_logs : "autor"
    users |o--o{ login_attempts : "quando o e-mail existe"

    notifications {
        uuid id PK
        uuid user_id FK
        notification_type type
        text reference_key "UK(user_id, type, reference_key)"
        text title
        text body
        text link
        timestamptz created_at
        timestamptz read_at
        timestamptz resolved_at
        timestamptz emailed_at
    }
    notification_preferences {
        uuid id PK
        uuid user_id FK
        notification_type type "UK(user_id, type)"
        boolean email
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
    login_attempts {
        uuid id PK
        text email
        inet ip
        boolean succeeded "nulo = em andamento"
        uuid user_id FK
        timestamptz attempted_at
    }
```
