-- Bucket privado dos comprovantes (docs/arquitetura/04-banco-de-dados.md, seção 11).
-- Localmente o config.toml também o declara; o "on conflict" deixa os dois caminhos convivendo.
-- Sem políticas de acesso: só o back-end (service_role) lê e grava, e o download é por URL assinada.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'attachments',
  'attachments',
  false,
  10 * 1024 * 1024,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/heic']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
