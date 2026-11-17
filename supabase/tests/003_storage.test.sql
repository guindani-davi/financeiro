-- Bucket de comprovantes: existe, é privado e só aceita os tipos e o tamanho combinados.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select is(
  (select public from storage.buckets where id = 'attachments'),
  false,
  'o bucket attachments existe e é privado'
);

select is(
  (select file_size_limit from storage.buckets where id = 'attachments'),
  10485760::bigint,
  'limite de 10 MB por arquivo'
);

select is(
  (select allowed_mime_types from storage.buckets where id = 'attachments'),
  array['application/pdf', 'image/jpeg', 'image/png', 'image/heic'],
  'só PDF e imagens'
);

select * from finish();
rollback;
