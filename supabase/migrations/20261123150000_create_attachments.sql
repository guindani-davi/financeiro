-- Fase 1, PR 6: comprovantes das transações (UC-15, docs/arquitetura/04-banco-de-dados.md, 11 e 14).

-- O envio passa pela API, e uma função da Vercel aceita no máximo 4,5 MB de corpo: 4 MB por arquivo.
update storage.buckets
   set file_size_limit = 4 * 1024 * 1024
 where id = 'attachments';

create table public.attachments (
  id              uuid        primary key,
  transaction_id  uuid        not null references public.transactions (id),
  storage_path    text        not null check (char_length(storage_path) <= 200),
  file_name       text        not null check (char_length(btrim(file_name)) between 1 and 200),
  mime_type       text        not null
                              check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/heic')),
  size_bytes      integer     not null check (size_bytes between 1 and 4194304),
  archived_at     timestamptz,
  created_at      timestamptz not null,
  created_by      uuid        not null references public.users (id),
  updated_at      timestamptz not null,
  updated_by      uuid        not null references public.users (id)
);

comment on table public.attachments is
  'Comprovantes (PDF ou imagem) no bucket privado attachments. Excluir = arquivar; o arquivo fica no bucket.';
comment on column public.attachments.storage_path is
  'Caminho gerado pelo back-end (transactions/aaaa/mm/<uuid>.<ext>); o nome original fica em file_name.';

create unique index attachments_storage_path_key on public.attachments (storage_path);
create index attachments_transaction_id_idx on public.attachments (transaction_id);
create index attachments_created_by_idx on public.attachments (created_by);
create index attachments_updated_by_idx on public.attachments (updated_by);

alter table public.attachments enable row level security;
revoke all on table public.attachments from public, anon, authenticated;
grant select, insert, update on table public.attachments to service_role;

select private.enable_auditing('public.attachments');
