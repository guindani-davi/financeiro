-- Reset dos dados (pedido do Davi em 2026-12-01): o banco volta ao estado de instalação, como se
-- ninguém tivesse lançado nada, à mão ou pela antiga importação do Pluggy. Ficam só os dois
-- usuários (mesmo e-mail e senha) e a carga inicial das categorias e instituições. Sai tudo o
-- mais, inclusive o histórico de auditoria, as tentativas de login e as sessões (todos entram de
-- novo). O backup diário anterior guarda o estado de antes (04-banco-de-dados.md, seção 21.5).
--
-- Num banco novo (CI, restauração de um backup posterior) as tabelas já estão vazias: não faz
-- nada.

-- 1. Os dados de uso. TRUNCATE não dispara os triggers de auditoria (são por linha) e recusa se
--    alguma tabela que referencia uma destas ficar de fora da lista.
truncate table
  public.allowance_allocations,
  public.allowances,
  public.attachments,
  public.budget_lines,
  public.budget_month_overrides,
  public.budget_months,
  public.commitment_amounts,
  public.commitment_occurrences,
  public.commitments,
  public.financing_installments,
  public.financing_prepayments,
  public.financing_contracts,
  public.investment_movements,
  public.investment_snapshots,
  public.notification_preferences,
  public.notifications,
  public.occurrence_dismissals,
  public.people,
  public.refund_links,
  public.refund_write_offs,
  public.reserve_accounts,
  public.reserves,
  public.split_shares,
  public.transaction_items,
  public.transactions,
  public.accounts,
  public.password_reset_tokens,
  public.refresh_tokens,
  public.login_attempts
restart identity;

-- 2. Categorias, subcategorias e instituições criadas pelas pessoas (a carga inicial tem
--    created_by nulo e fica). Em produção não há nenhuma.
delete from public.subcategories where created_by is not null;
delete from public.categories where created_by is not null;
delete from public.institutions where created_by is not null;

-- 3. Por último o histórico, inclusive o que os deletes acima registraram.
truncate table public.audit_logs restart identity;
