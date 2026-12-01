-- Fase 6, PR 13: aviso de retrato da caixinha no fim do mês (UC-64; 04-banco-de-dados.md,
-- seção 21).
alter type public.notification_type add value 'investment_snapshot_missing';
