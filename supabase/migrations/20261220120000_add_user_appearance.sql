-- Aparência por usuário (Configurações › Aparência): o tema do DaisyUI que cada um escolheu.
-- O nome do tema fica como texto e é validado no back-end contra a lista do pacote, para um tema
-- novo do DaisyUI não pedir migration.

alter table public.users
  add column theme_mode text not null default 'auto'
    constraint users_theme_mode_check check (theme_mode in ('auto', 'fixed')),
  add column theme_light text not null default 'light'
    constraint users_theme_light_check check (theme_light <> ''),
  add column theme_dark text not null default 'dark'
    constraint users_theme_dark_check check (theme_dark <> ''),
  add column theme_fixed text not null default 'light'
    constraint users_theme_fixed_check check (theme_fixed <> '');

comment on column public.users.theme_mode is
  'auto: segue o claro/escuro do sistema (theme_light/theme_dark); fixed: usa theme_fixed.';
comment on column public.users.theme_light is 'Tema do DaisyUI no modo automático com o sistema claro.';
comment on column public.users.theme_dark is 'Tema do DaisyUI no modo automático com o sistema escuro.';
comment on column public.users.theme_fixed is 'Tema do DaisyUI no modo fixo.';
