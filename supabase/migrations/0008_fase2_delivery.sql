-- LAV365 · Fase 2 · delivery: clientes, pedidos (coleta e entrega), histórico de status e fotos

create table public.delivery_clientes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 2 and 80),
  telefone text not null unique check (telefone ~ '^55[0-9]{10,11}$'),
  endereco text not null check (length(trim(endereco)) >= 5),
  bairro text,
  complemento text,
  referencia text,
  observacoes text,
  criado_em timestamptz not null default now()
);

create table public.entregas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.delivery_clientes(id) on delete restrict,
  unidade_id uuid references public.unidades(id) on delete set null,
  status text not null default 'agendada'
    check (status in ('agendada','coletada','lavando','pronta','em_entrega','entregue','cancelada')),
  servico text not null default 'lavar e secar' check (length(trim(servico)) >= 3),
  coleta_prevista timestamptz not null,
  entrega_prevista timestamptz,
  coletado_em timestamptz,
  entregue_em timestamptz,
  peso_kg numeric(6,1) check (peso_kg is null or peso_kg > 0),
  pecas integer check (pecas is null or pecas >= 0),
  valor numeric(12,2) not null default 0 check (valor >= 0),
  taxa_entrega numeric(12,2) not null default 0 check (taxa_entrega >= 0),
  forma_pagamento text check (forma_pagamento is null or forma_pagamento in ('pix','dinheiro','cartao')),
  pago_em date,
  observacoes text,
  criado_por uuid not null default auth.uid() references public.perfis(id),
  criado_em timestamptz not null default now(),
  check (entrega_prevista is null or entrega_prevista >= coleta_prevista)
);
create index on public.entregas (status);
create index on public.entregas (coleta_prevista);
create index on public.entregas (cliente_id);
create index on public.entregas (unidade_id);
create index on public.entregas (criado_por);

create table public.entrega_eventos (
  id uuid primary key default gen_random_uuid(),
  entrega_id uuid not null references public.entregas(id) on delete cascade,
  status text not null,
  observacao text,
  usuario_id uuid not null default auth.uid() references public.perfis(id),
  criado_em timestamptz not null default now()
);
create index on public.entrega_eventos (entrega_id, criado_em);
create index on public.entrega_eventos (usuario_id);

create table public.entrega_fotos (
  id uuid primary key default gen_random_uuid(),
  entrega_id uuid not null references public.entregas(id) on delete cascade,
  caminho text not null,
  momento text not null check (momento in ('coleta','entrega','dano','outro')),
  criado_por uuid not null default auth.uid() references public.perfis(id),
  criado_em timestamptz not null default now()
);
create index on public.entrega_fotos (entrega_id);
create index on public.entrega_fotos (criado_por);

-- muda o status com regra de fluxo (só avança ou cancela) e registra o histórico, tudo numa transação
create function public.mudar_status_entrega(p_entrega uuid, p_status text, p_obs text default null) returns void
language plpgsql security invoker set search_path = ''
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
  insert into public.entrega_eventos (entrega_id, status, observacao)
  values (p_entrega, p_status, nullif(trim(coalesce(p_obs, '')), ''));
end $$;
revoke all on function public.mudar_status_entrega(uuid, text, text) from public, anon;
grant execute on function public.mudar_status_entrega(uuid, text, text) to authenticated;

-- permissões e RLS
revoke all on public.delivery_clientes, public.entregas, public.entrega_eventos, public.entrega_fotos from anon;
grant select, insert, update, delete on public.delivery_clientes, public.entregas, public.entrega_eventos, public.entrega_fotos to authenticated;
alter table public.delivery_clientes enable row level security;
alter table public.entregas enable row level security;
alter table public.entrega_eventos enable row level security;
alter table public.entrega_fotos enable row level security;

create policy dclientes_ler on public.delivery_clientes for select to authenticated using ((select private.papel_atual()) is not null);
create policy entregas_ler on public.entregas for select to authenticated using ((select private.papel_atual()) is not null);
create policy eventos_ler on public.entrega_eventos for select to authenticated using ((select private.papel_atual()) is not null);
create policy efotos_ler on public.entrega_fotos for select to authenticated using ((select private.papel_atual()) is not null);

create policy dclientes_escreve on public.delivery_clientes for insert to authenticated
  with check ((select private.papel_atual()) in ('admin','operador'));
create policy dclientes_atualiza on public.delivery_clientes for update to authenticated
  using ((select private.papel_atual()) in ('admin','operador')) with check ((select private.papel_atual()) in ('admin','operador'));
create policy dclientes_apaga on public.delivery_clientes for delete to authenticated
  using ((select private.papel_atual()) = 'admin');

create policy entregas_insere on public.entregas for insert to authenticated
  with check ((select private.papel_atual()) in ('admin','operador') and criado_por = (select auth.uid()));
create policy entregas_atualiza on public.entregas for update to authenticated
  using ((select private.papel_atual()) in ('admin','operador')) with check ((select private.papel_atual()) in ('admin','operador'));
create policy entregas_apaga on public.entregas for delete to authenticated
  using ((select private.papel_atual()) = 'admin');

create policy eventos_insere on public.entrega_eventos for insert to authenticated
  with check ((select private.papel_atual()) in ('admin','operador') and usuario_id = (select auth.uid()));
create policy efotos_insere on public.entrega_fotos for insert to authenticated
  with check ((select private.papel_atual()) in ('admin','operador') and criado_por = (select auth.uid()));
create policy efotos_apaga on public.entrega_fotos for delete to authenticated
  using ((select private.papel_atual()) = 'admin');

-- fotos da coleta/entrega (bucket privado)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('entregas', 'entregas', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy fotos_entregas_ler on storage.objects for select to authenticated
  using (bucket_id = 'entregas' and (select private.papel_atual()) is not null);
create policy fotos_entregas_enviar on storage.objects for insert to authenticated
  with check (bucket_id = 'entregas' and (select private.papel_atual()) in ('admin','operador'));
create policy fotos_entregas_apagar on storage.objects for delete to authenticated
  using (bucket_id = 'entregas' and (select private.papel_atual()) = 'admin');
