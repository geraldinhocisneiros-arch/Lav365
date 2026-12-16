-- LAV365 · parâmetros do negócio (preços e custos por ciclo), editados na tela Configurações

create table public.parametros (
  chave text primary key check (chave in ('preco_lavagem','preco_secagem','custo_lavagem','custo_secagem')),
  valor numeric(10,2) check (valor is null or valor >= 0),
  atualizado_em timestamptz not null default now()
);

insert into public.parametros (chave) values ('preco_lavagem'),('preco_secagem'),('custo_lavagem'),('custo_secagem');

revoke all on public.parametros from anon;
grant select, insert, update on public.parametros to authenticated;
alter table public.parametros enable row level security;

create policy parametros_ler on public.parametros for select to authenticated
  using ((select private.papel_atual()) in ('admin','socio'));
create policy parametros_atualiza on public.parametros for update to authenticated
  using ((select private.papel_atual()) = 'admin') with check ((select private.papel_atual()) = 'admin');
