-- Troque SEU@EMAIL.COM (aparece 2 vezes) pelo e-mail do admin, em letras minúsculas
create table public.albuns (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 1 and 60),
  pasta text not null check (pasta ~ '^[A-Za-z0-9_-]{10,}$'),
  criado_em timestamptz not null default now()
);
alter table public.albuns enable row level security;
grant select on public.albuns to anon, authenticated;
grant insert, delete on public.albuns to authenticated;

create policy "todos veem" on public.albuns for select using (true);
create policy "admin publica" on public.albuns for insert to authenticated
  with check ((auth.jwt() ->> 'email') = 'SEU@EMAIL.COM');
create policy "admin remove" on public.albuns for delete to authenticated
  using ((auth.jwt() ->> 'email') = 'SEU@EMAIL.COM');
