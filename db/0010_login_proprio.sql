-- LAV365 · migração para o Neon: login próprio e fim da dependência do Supabase.
-- Roda UMA vez, no banco já restaurado no Neon. Seguro de repetir (idempotente) e tudo-ou-nada (uma transação).
--
--   node scripts/migrate.mjs db/0010_login_proprio.sql        (com DATABASE_URL no ambiente)
--   ou cole no SQL Editor do Neon.
--
-- O que muda:
--  * public.perfis passa a ser a tabela de usuários (id, e-mail, senha_hash). Os ids são os mesmos de antes,
--    então visitas, chamados, entregas etc. continuam apontando para as mesmas pessoas.
--  * Se o restore trouxe auth.users, as senhas (bcrypt) são copiadas e continuam valendo.
--  * Nascem as tabelas sessoes (cookie de login) e tentativas_login (freio contra adivinhar senha).
--  * Some tudo que dependia do Supabase: RLS, policies, auth.uid(), o trigger em auth.users.
--    A autorização por papel (admin/operador/sócio) agora é feita pelo código (lib/auth.ts › exigirPerfil).
--  * As 3 funções SQL deixam de ler o usuário do JWT e recebem o id por parâmetro.
begin;

-- 1. perfis vira a tabela de usuários -----------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select c.conname
      from pg_constraint c
     where c.conrelid = 'public.perfis'::regclass
       and c.contype = 'f'
       and c.confrelid::regclass::text in ('auth.users', 'users')
  loop
    execute format('alter table public.perfis drop constraint %I', r.conname);
  end loop;
end $$;

alter table public.perfis alter column id set default gen_random_uuid();
alter table public.perfis add column if not exists senha_hash text;
alter table public.perfis add column if not exists senha_alterada_em timestamptz;
create unique index if not exists perfis_email_unico on public.perfis (lower(email));

-- traz as senhas do Supabase (bcrypt, formato $2a$/$2b$) quando a tabela auth.users veio no restore
do $$
begin
  if to_regclass('auth.users') is not null then
    execute $q$
      update public.perfis p
         set senha_hash = u.encrypted_password
        from auth.users u
       where u.id = p.id
         and p.senha_hash is null
         and coalesce(u.encrypted_password, '') <> ''
    $q$;
  end if;
end $$;

-- 2. sessões e freio de login ---------------------------------------------------------------------------
create table if not exists public.sessoes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfis(id) on delete cascade,
  token_hash text not null unique,          -- SHA-256 do token do cookie; o token em si nunca é gravado
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null,
  user_agent text
);
create index if not exists sessoes_usuario_idx on public.sessoes (usuario_id);
create index if not exists sessoes_expira_idx on public.sessoes (expira_em);

create table if not exists public.tentativas_login (
  id bigint generated always as identity primary key,
  chave text not null,                      -- 'email:fulano@x.com' ou 'ip:1.2.3.4'
  criado_em timestamptz not null default now()
);
create index if not exists tentativas_login_chave_idx on public.tentativas_login (chave, criado_em);

-- 3. quem criou o registro agora vem do código, não do JWT ---------------------------------------------
alter table public.visitas           alter column usuario_id drop default;
alter table public.chamados          alter column aberto_por drop default;
alter table public.insumo_movimentos alter column usuario_id drop default;
alter table public.entregas          alter column criado_por drop default;
alter table public.entrega_eventos   alter column usuario_id drop default;
alter table public.entrega_fotos     alter column criado_por drop default;

-- 4. fim do RLS e das policies do Supabase ----------------------------------------------------------------
do $$
declare r record;
begin
  -- policies das tabelas do sistema e as do Storage do Supabase (storage.objects), se vieram no restore
  for r in
    select schemaname, tablename, policyname
      from pg_policies
     where schemaname = 'public'
        or coalesce(qual, '') || coalesce(with_check, '') like '%papel_atual%'
  loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I disable row level security', r.tablename);
  end loop;
end $$;

-- 5. gancho que criava o perfil quando nascia um usuário no Supabase Auth ---------------------------------
do $$
begin
  if to_regclass('auth.users') is not null then
    execute 'drop trigger if exists ao_criar_usuario on auth.users';
  end if;
end $$;
drop function if exists private.novo_usuario();

-- 6. funções sem JWT --------------------------------------------------------------------------------------
drop function if exists public.concluir_manutencao(uuid);
create function public.concluir_manutencao(p_plano uuid) returns void
language plpgsql set search_path = ''
as $$
begin
  update public.manutencao_planos p
     set ultima_em = current_date,
         ultima_ciclos = m.ciclos_atuais
    from public.maquinas m
   where p.id = p_plano and m.id = p.maquina_id;
end $$;

drop function if exists public.registrar_visita(uuid, uuid, text, text[], jsonb, jsonb);
drop function if exists public.registrar_visita(uuid, uuid, uuid, text, text[], jsonb, jsonb);
create function public.registrar_visita(
  p_usuario uuid,
  p_visita_id uuid,
  p_unidade uuid,
  p_observacoes text,
  p_fotos text[],
  p_checklist jsonb,
  p_leituras jsonb
) returns void
language plpgsql set search_path = ''
as $$
declare
  l jsonb;
  atual integer;
begin
  insert into public.visitas (id, unidade_id, usuario_id, observacoes, fotos)
  values (p_visita_id, p_unidade, p_usuario, nullif(trim(p_observacoes), ''), coalesce(p_fotos, '{}'));

  insert into public.visita_checklist (visita_id, item, ok, observacao)
  select p_visita_id, c->>'item', (c->>'ok')::boolean, nullif(trim(c->>'observacao'), '')
  from jsonb_array_elements(coalesce(p_checklist, '[]'::jsonb)) c;

  for l in select * from jsonb_array_elements(coalesce(p_leituras, '[]'::jsonb)) loop
    select ciclos_atuais into atual
      from public.maquinas
     where id = (l->>'maquina_id')::uuid and unidade_id = p_unidade;
    if atual is null then
      raise exception 'máquina não pertence a esta unidade';
    end if;
    if (l->>'ciclos')::integer < atual then
      raise exception 'leitura menor que a anterior (anterior: %)', atual;
    end if;
    insert into public.visita_leituras (visita_id, maquina_id, ciclos)
    values (p_visita_id, (l->>'maquina_id')::uuid, (l->>'ciclos')::integer);
  end loop;
end $$;

drop function if exists public.mudar_status_entrega(uuid, text, text);
drop function if exists public.mudar_status_entrega(uuid, text, text, uuid);
create function public.mudar_status_entrega(p_entrega uuid, p_status text, p_obs text, p_usuario uuid) returns void
language plpgsql set search_path = ''
as $$
declare
  atual text;
  ordem text[] := array['agendada','coletada','lavando','pronta','em_entrega','entregue'];
begin
  select status into atual from public.entregas where id = p_entrega for update;
  if atual is null then raise exception 'entrega não encontrada'; end if;
  if atual in ('entregue','cancelada') then raise exception 'entrega já finalizada'; end if;
  if p_status <> 'cancelada' then
    if array_position(ordem, p_status) is null then raise exception 'status inválido'; end if;
    if array_position(ordem, p_status) <= array_position(ordem, atual) then
      raise exception 'não é possível voltar o status';
    end if;
  end if;
  update public.entregas
     set status = p_status,
         coletado_em = case when p_status in ('coletada','lavando','pronta','em_entrega','entregue')
                            then coalesce(coletado_em, now()) else coletado_em end,
         entregue_em = case when p_status = 'entregue' then now() else entregue_em end
   where id = p_entrega;
  insert into public.entrega_eventos (entrega_id, status, observacao, usuario_id)
  values (p_entrega, p_status, nullif(trim(coalesce(p_obs, '')), ''), p_usuario);
end $$;

-- a função de papel só existia para as policies (se algo de fora ainda depender dela, ela fica: é inofensiva)
do $$
begin
  drop function if exists private.papel_atual();
exception when dependent_objects_still_exist then
  raise notice 'private.papel_atual() mantida: ainda há objetos que dependem dela';
end $$;

commit;
