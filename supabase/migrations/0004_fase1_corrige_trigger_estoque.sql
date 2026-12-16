-- LAV365 · corrige o trigger de estoque.
-- O INSERT ... ON CONFLICT validava saldo >= 0 na linha proposta (negativa em saídas) antes de
-- resolver o conflito, o que fazia TODA saída falhar. Agora atualiza primeiro e só insere se faltar a linha.
create or replace function private.aplicar_movimento() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  delta numeric := case when new.tipo = 'entrada' then new.quantidade else -new.quantidade end;
begin
  update public.insumo_estoque
     set saldo = saldo + delta
   where insumo_id = new.insumo_id and unidade_id = new.unidade_id;
  if not found then
    insert into public.insumo_estoque (insumo_id, unidade_id, saldo)
    values (new.insumo_id, new.unidade_id, delta)
    on conflict (insumo_id, unidade_id)
    do update set saldo = public.insumo_estoque.saldo + excluded.saldo;
  end if;
  return new;
end $$;
