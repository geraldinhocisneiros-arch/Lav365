-- LAV365 · Fase 1 · esquema base (já aplicado no projeto Supabase "LAV 365")
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- PERFIS
create table public.perfis (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null default '',
  email text,
  papel text not null default 'operador' check (papel in ('admin','operador','socio')),
  ativo boolean not null default false,
  criado_em timestamptz not null default now()
);

create function private.papel_atual() returns text
language sql stable security definer set search_path = ''
as $$ select papel from public.perfis where id = (select auth.uid()) and ativo $$;
revoke all on function private.papel_atual() from public, anon;
grant execute on function private.papel_atual() to authenticated;

create function private.novo_usuario() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.perfis (id, nome, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome',''), new.email);
  return new;
end $$;
revoke all on function private.novo_usuario() from public, anon, authenticated;
create trigger ao_criar_usuario after insert on auth.users
for each row execute function private.novo_usuario();

-- UNIDADES E MAQUINAS
create table public.unidades (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  endereco text,
  ativa boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.maquinas (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references public.unidades(id) on delete restrict,
  codigo text not null,
  tipo text not null default 'a_definir' check (tipo in ('lavadora','secadora','a_definir')),
  capacidade_kg numeric(6,1) check (capacidade_kg is null or capacidade_kg > 0),
  marca text,
  modelo text,
  instalada_em date,
  ciclos_atuais integer not null default 0 check (ciclos_atuais >= 0),
  ciclos_lido_em timestamptz,
  status text not null default 'operando' check (status in ('operando','em_manutencao','parada')),
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (unidade_id, codigo)
);
create index on public.maquinas (unidade_id);

-- VISITAS
create table public.visitas (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references public.unidades(id) on delete restrict,
  usuario_id uuid not null default auth.uid() references public.perfis(id),
  realizada_em timestamptz not null default now(),
  observacoes text,
  fotos text[] not null default '{}'
);
create index on public.visitas (unidade_id, realizada_em desc);
create index on public.visitas (usuario_id);

create table public.visita_checklist (
  id uuid primary key default gen_random_uuid(),
  visita_id uuid not null references public.visitas(id) on delete cascade,
  item text not null,
  ok boolean not null,
  observacao text
);
create index on public.visita_checklist (visita_id);

create table public.visita_leituras (
  id uuid primary key default gen_random_uuid(),
  visita_id uuid not null references public.visitas(id) on delete cascade,
  maquina_id uuid not null references public.maquinas(id) on delete restrict,
  ciclos integer not null check (ciclos >= 0)
);
create index on public.visita_leituras (visita_id);
create index on public.visita_leituras (maquina_id);

create function private.aplicar_leitura() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.maquinas
     set ciclos_atuais = new.ciclos, ciclos_lido_em = now()
   where id = new.maquina_id;
  return new;
end $$;
revoke all on function private.aplicar_leitura() from public, anon, authenticated;
create trigger ao_inserir_leitura after insert on public.visita_leituras
for each row execute function private.aplicar_leitura();

-- CHAMADOS E MANUTENCAO
create table public.chamados (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid not null references public.unidades(id) on delete restrict,
  maquina_id uuid references public.maquinas(id) on delete set null,
  aberto_por uuid not null default auth.uid() references public.perfis(id),
  titulo text not null check (length(titulo) between 3 and 120),
  descricao text,
  prioridade text not null default 'media' check (prioridade in ('baixa','media','alta')),
  status text not null default 'aberto' check (status in ('aberto','em_andamento','resolvido')),
  custo numeric(12,2) check (custo is null or custo >= 0),
  aberto_em timestamptz not null default now(),
  resolvido_em timestamptz
);
create index on public.chamados (unidade_id, status);
create index on public.chamados (maquina_id);

create table public.manutencao_planos (
  id uuid primary key default gen_random_uuid(),
  maquina_id uuid not null references public.maquinas(id) on delete cascade,
  descricao text not null,
  a_cada_dias integer check (a_cada_dias is null or a_cada_dias > 0),
  a_cada_ciclos integer check (a_cada_ciclos is null or a_cada_ciclos > 0),
  ultima_em date not null default current_date,
  ultima_ciclos integer not null default 0,
  check (a_cada_dias is not null or a_cada_ciclos is not null)
);
create index on public.manutencao_planos (maquina_id);

create function public.concluir_manutencao(p_plano uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if (select private.papel_atual()) not in ('admin','operador') then
    raise exception 'sem permissão';
  end if;
  update public.manutencao_planos p
     set ultima_em = current_date,
         ultima_ciclos = m.ciclos_atuais
    from public.maquinas m
   where p.id = p_plano and m.id = p.maquina_id;
end $$;
revoke all on function public.concluir_manutencao(uuid) from public, anon;
grant execute on function public.concluir_manutencao(uuid) to authenticated;

-- INSUMOS
create table public.insumos (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  medida text not null default 'un',
  ativo boolean not null default true
);

create table public.insumo_estoque (
  insumo_id uuid not null references public.insumos(id) on delete cascade,
  unidade_id uuid not null references public.unidades(id) on delete cascade,
  saldo numeric(12,3) not null default 0 check (saldo >= 0),
  minimo numeric(12,3) not null default 0 check (minimo >= 0),
  primary key (insumo_id, unidade_id)
);
create index on public.insumo_estoque (unidade_id);

create table public.insumo_movimentos (
  id uuid primary key default gen_random_uuid(),
  insumo_id uuid not null references public.insumos(id) on delete restrict,
  unidade_id uuid not null references public.unidades(id) on delete restrict,
  tipo text not null check (tipo in ('entrada','saida','perda')),
  quantidade numeric(12,3) not null check (quantidade > 0),
  custo_total numeric(12,2) check (custo_total is null or custo_total >= 0),
  usuario_id uuid not null default auth.uid() references public.perfis(id),
  observacao text,
  criado_em timestamptz not null default now()
);
create index on public.insumo_movimentos (insumo_id, unidade_id, criado_em desc);
create index on public.insumo_movimentos (usuario_id);

create function private.aplicar_movimento() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.insumo_estoque (insumo_id, unidade_id, saldo)
  values (new.insumo_id, new.unidade_id,
          case when new.tipo = 'entrada' then new.quantidade else -new.quantidade end)
  on conflict (insumo_id, unidade_id)
  do update set saldo = public.insumo_estoque.saldo + excluded.saldo;
  return new;
end $$;
revoke all on function private.aplicar_movimento() from public, anon, authenticated;
create trigger ao_inserir_movimento after insert on public.insumo_movimentos
for each row execute function private.aplicar_movimento();

-- FINANCEIRO
create table public.lancamentos (
  id uuid primary key default gen_random_uuid(),
  unidade_id uuid references public.unidades(id) on delete restrict,
  tipo text not null check (tipo in ('pagar','receber')),
  categoria text not null,
  descricao text not null,
  valor numeric(12,2) not null check (valor > 0),
  vencimento date not null,
  pago_em date,
  origem text not null default 'manual' check (origem in ('manual','totem','adquirente')),
  criado_em timestamptz not null default now()
);
create index on public.lancamentos (unidade_id, vencimento);
create index on public.lancamentos (tipo, vencimento);

-- PERMISSOES E RLS
revoke all on all tables in schema public from anon;
grant select, insert, update, delete on all tables in schema public to authenticated;

alter table public.perfis enable row level security;
alter table public.unidades enable row level security;
alter table public.maquinas enable row level security;
alter table public.visitas enable row level security;
alter table public.visita_checklist enable row level security;
alter table public.visita_leituras enable row level security;
alter table public.chamados enable row level security;
alter table public.manutencao_planos enable row level security;
alter table public.insumos enable row level security;
alter table public.insumo_estoque enable row level security;
alter table public.insumo_movimentos enable row level security;
alter table public.lancamentos enable row level security;

create policy perfis_ler on public.perfis for select to authenticated
  using (id = (select auth.uid()) or (select private.papel_atual()) in ('admin','socio'));
create policy perfis_admin_altera on public.perfis for update to authenticated
  using ((select private.papel_atual()) = 'admin')
  with check ((select private.papel_atual()) = 'admin');

create policy unidades_ler on public.unidades for select to authenticated using ((select private.papel_atual()) is not null);
create policy maquinas_ler on public.maquinas for select to authenticated using ((select private.papel_atual()) is not null);
create policy visitas_ler on public.visitas for select to authenticated using ((select private.papel_atual()) is not null);
create policy checklist_ler on public.visita_checklist for select to authenticated using ((select private.papel_atual()) is not null);
create policy leituras_ler on public.visita_leituras for select to authenticated using ((select private.papel_atual()) is not null);
create policy chamados_ler on public.chamados for select to authenticated using ((select private.papel_atual()) is not null);
create policy planos_ler on public.manutencao_planos for select to authenticated using ((select private.papel_atual()) is not null);
create policy insumos_ler on public.insumos for select to authenticated using ((select private.papel_atual()) is not null);
create policy estoque_ler on public.insumo_estoque for select to authenticated using ((select private.papel_atual()) is not null);
create policy movimentos_ler on public.insumo_movimentos for select to authenticated using ((select private.papel_atual()) is not null);

create policy lancamentos_ler on public.lancamentos for select to authenticated
  using ((select private.papel_atual()) in ('admin','socio'));

create policy unidades_admin on public.unidades for all to authenticated
  using ((select private.papel_atual()) = 'admin') with check ((select private.papel_atual()) = 'admin');
create policy maquinas_admin on public.maquinas for all to authenticated
  using ((select private.papel_atual()) = 'admin') with check ((select private.papel_atual()) = 'admin');
create policy planos_admin on public.manutencao_planos for all to authenticated
  using ((select private.papel_atual()) = 'admin') with check ((select private.papel_atual()) = 'admin');
create policy insumos_admin on public.insumos for all to authenticated
  using ((select private.papel_atual()) = 'admin') with check ((select private.papel_atual()) = 'admin');
create policy estoque_admin on public.insumo_estoque for all to authenticated
  using ((select private.papel_atual()) = 'admin') with check ((select private.papel_atual()) = 'admin');
create policy lancamentos_admin on public.lancamentos for all to authenticated
  using ((select private.papel_atual()) = 'admin') with check ((select private.papel_atual()) = 'admin');
create policy chamados_admin on public.chamados for update to authenticated
  using ((select private.papel_atual()) = 'admin') with check ((select private.papel_atual()) = 'admin');
create policy chamados_admin_del on public.chamados for delete to authenticated
  using ((select private.papel_atual()) = 'admin');
create policy visitas_admin_del on public.visitas for delete to authenticated
  using ((select private.papel_atual()) = 'admin');

create policy visitas_inserir on public.visitas for insert to authenticated
  with check ((select private.papel_atual()) in ('admin','operador') and usuario_id = (select auth.uid()));
create policy checklist_inserir on public.visita_checklist for insert to authenticated
  with check (
    (select private.papel_atual()) in ('admin','operador')
    and exists (select 1 from public.visitas v where v.id = visita_id and v.usuario_id = (select auth.uid()))
  );
create policy leituras_inserir on public.visita_leituras for insert to authenticated
  with check (
    (select private.papel_atual()) in ('admin','operador')
    and exists (select 1 from public.visitas v where v.id = visita_id and v.usuario_id = (select auth.uid()))
  );
create policy chamados_inserir on public.chamados for insert to authenticated
  with check ((select private.papel_atual()) in ('admin','operador') and aberto_por = (select auth.uid()));
create policy movimentos_inserir on public.insumo_movimentos for insert to authenticated
  with check ((select private.papel_atual()) in ('admin','operador') and usuario_id = (select auth.uid()));

-- FOTOS DAS VISITAS (bucket privado)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('visitas', 'visitas', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy fotos_visitas_ler on storage.objects for select to authenticated
  using (bucket_id = 'visitas' and (select private.papel_atual()) is not null);
create policy fotos_visitas_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'visitas' and (select private.papel_atual()) in ('admin','operador'));
